// Bu bilgisayardaki (Ollama, LM Studio) ya da yerel ağdaki modele bağlanır.
// Yalnız kayıtları okur; ürettiği cümle ve öneriler çekirdekteki kurallardan geçmeden yazılmaz.
import { dayAt } from '../core/dates.ts';
import { isLocalAddress, parseAnswer, questions, tidy, type Question } from '../core/brief.ts';
import { Refusal } from '../core/commands.ts';
import { newId } from '../core/ids.ts';
import { noLink, type LinkStatus } from '../core/protocol.ts';
import type { Fetch } from './gitlab.ts';
import type { Records } from './records.ts';

interface Options { records: Records; now: () => number; fetch?: Fetch; onStatus?: () => void; log?: (where: string, error: unknown) => void }
interface Memory { at: number | null; keys: Record<string, string> }

const MINUTE = 60_000;
/** Kullanıcı işini bitirsin diye beklenen süre ve iki çalışma arasındaki en kısa ara. */
const QUIET = 3 * MINUTE, BETWEEN = 30 * MINUTE;
const NOT_LOCAL = 'Yalnız bu bilgisayardaki ya da yerel ağdaki bir model kullanılabilir.';

export class AiLink {
  status = noLink;
  #o: Options;
  #work: Promise<void> | null = null;
  #changed = 0;
  #ran = -Infinity;

  constructor(options: Options) {
    this.#o = options;
    options.records.own.onChange(() => (this.#changed = options.now()));
    this.apply();
  }
  get #settings() {
    return this.#o.records.settings.ai;
  }
  #report(patch: Partial<LinkStatus>) {
    this.status = { ...this.status, ...patch };
    this.#o.onStatus?.();
  }

  // Ayarlar

  /** Adresi sınar, sohbet edebilen modelleri döndürür ve bağlantıyı açar. */
  async connect(address: string): Promise<string[]> {
    const url = address.trim().replace(/\/+$/, ''), models = await this.models(url);
    if (!models.length) throw new Refusal('Sunucu açık ama yüklü bir model yok.');
    const { model } = this.#settings;
    this.#o.records.saveSettings({ ai: { on: true, url, model: models.includes(model) ? model : models[0]! } });
    this.apply();
    return models;
  }
  async models(url = this.#settings.url): Promise<string[]> {
    const { data } = (await this.#call(`${url}/models`)) as { data?: { id?: unknown }[] };
    if (!Array.isArray(data)) throw new Refusal('Bu adreste bir model sunucusu bulunamadı.');
    return data.map((m) => m.id).filter((id): id is string => typeof id === 'string' && !/embed|rerank|whisper/i.test(id));
  }
  /** Ayar değişince: kapatılan bölümlerin yazdıklarını siler. */
  apply() {
    const { own } = this.#o.records, { on, model, status, day, tasks } = this.#settings;
    own.external(tidy(own.state, on ? { status, day, tasks } : { status: false, day: false, tasks: false }));
    if (!on) own.setMeta('ai', undefined);
    this.#report({ ready: on && !!model, at: this.#memory.at, ...(!on && { problem: null }) });
  }

  // Çalışma

  get #memory(): Memory {
    return this.#o.records.own.getMeta<Memory>('ai') ?? { at: null, keys: {} };
  }
  #pending(): Question[] {
    const { records, now } = this.#o, at = now(), { on, model, ...allowed } = this.#settings, { keys } = this.#memory;
    return on && model ? questions(records.own.state, allowed, { now: at, today: dayAt(at), id: () => newId(at) }).filter((q) => keys[q.id] !== q.key) : [];
  }
  /** Her dakika çağrılır. Yeni bir şey yoksa modele hiç gidilmez. */
  async tick() {
    const now = this.#o.now();
    if (now - this.#changed >= QUIET && now - this.#ran >= BETWEEN && this.#pending().length) await this.run();
  }
  /** Aynı anda tek çalışma yapılır. */
  run(): Promise<void> {
    return (this.#work ??= this.#run().finally(() => (this.#work = null)));
  }
  async #run() {
    const { own } = this.#o.records, pending = this.#pending(), { url, model } = this.#settings;
    this.#ran = this.#o.now();
    if (!pending.length) return;
    this.#report({ busy: true });
    try {
      for (const q of pending) {
        const answer = parseAnswer(await this.#ask(url, model, q)), at = this.#o.now();
        // Cevap beklenirken ayar değiştiyse sonuç atılır.
        const { on, model: current, ...allowed } = this.#settings;
        if (!on || current !== model) break;
        own.external(q.accept(own.state, answer, { now: at, today: dayAt(at), id: () => newId(at) }));
        own.external(tidy(own.state, allowed));
        own.setMeta('ai', { at, keys: { ...this.#memory.keys, [q.id]: q.key } } satisfies Memory);
      }
      this.#report({ busy: false, at: this.#memory.at, problem: null });
    } catch (error) {
      if (!(error instanceof Refusal)) this.#o.log?.('yapay zekâ', error);
      this.#report({ busy: false, problem: error instanceof Refusal ? error.message : 'Modelden beklenmeyen bir yanıt geldi.' });
    }
  }

  async #ask(url: string, model: string, { system, user, schema }: Question): Promise<string> {
    const plain = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.2, max_tokens: 1000, stream: false };
    const shaped = { ...plain, reasoning_effort: 'none', response_format: { type: 'json_schema', json_schema: { name: 'yanit', strict: true, schema } } };
    const reply = (await this.#call(`${url}/chat/completions`, shaped, plain)) as { choices?: { message?: { content?: unknown } }[] };
    const content = reply.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : '';
  }
  /** `simpler`, sunucu ilk isteğin seçeneklerini tanımazsa gönderilir. */
  async #call(url: string, body?: object, simpler?: object): Promise<unknown> {
    if (!isLocalAddress(url)) throw new Refusal(NOT_LOCAL);
    let reply: Response;
    try {
      reply = await (this.#o.fetch ?? globalThis.fetch)(url, {
        method: body ? 'POST' : 'GET', headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }) },
        ...(body && { body: JSON.stringify(body) }), redirect: 'manual', credentials: 'omit', cache: 'no-store',
        // Büyük bir modelin belleğe yüklenmesi dakikalar sürebilir.
        signal: AbortSignal.timeout(body ? 5 * MINUTE : 10_000),
      });
    } catch {
      throw new Refusal('Modele ulaşılamadı. Ollama ya da LM Studio açık mı?');
    }
    if (simpler && [400, 422].includes(reply.status)) return this.#call(url, simpler);
    if (!reply.ok) throw new Refusal(`Model yanıt vermedi (${reply.status || 'yönlendirme'}).`);
    try {
      const data: unknown = await reply.json();
      return typeof data === 'object' && data !== null ? data : {};
    } catch {
      throw new Refusal('Bu adreste bir model sunucusu bulunamadı.');
    }
  }
}
