// Kullanıcının yazdığı model sunucusuna bağlanır: bu bilgisayar (Ollama, LM Studio), yerel ağ ya da şirketin sunucusu.
// Yalnız kayıtları okur; ürettiği cümle ve öneriler çekirdekteki kurallardan geçmeden yazılmaz.
import { aiRoots } from '../core/ai-address.ts';
import { dayAt } from '../core/dates.ts';
import { parseAnswer, questions, tidy, type Question } from '../core/brief.ts';
import { Refusal } from '../core/commands.ts';
import { newId } from '../core/ids.ts';
import type { Id } from '../core/model.ts';
import { noteQuestions, type NoteTask } from '../core/notes.ts';
import { noLink, type LinkStatus } from '../core/protocol.ts';
import { BAD_CERTIFICATE, failure, isToken, NOT_KEPT, ServerKey, type Fetch, type Vault } from './outside.ts';
import type { Records } from './records.ts';

interface Options { records: Records; vault: Vault; now: () => number; fetch?: Fetch; onStatus?: () => void; log?: (where: string, error: unknown) => void }
interface Memory { at: number | null; keys: Record<string, string> }
interface Server { url: string; key: string | null }

const MINUTE = 60_000;
/** Kullanıcı işini bitirsin diye beklenen süre ve iki çalışma arasındaki en kısa ara. */
const QUIET = 3 * MINUTE, BETWEEN = 30 * MINUTE;
/** Sohbet için kullanılmayan modeller. */
const NOT_CHAT = /embed|rerank|whisper|minilm|diffusion|guard|\b(bge|e5|tts|clip)\b/i;
const REDIRECTS = 'Bu adres başka yere yönlendiriyor. Sunucunun API adresini yapıştır.';
const NEEDS_KEY = 'Bu sunucu erişim anahtarı istiyor.', BAD_KEY = 'Erişim anahtarı geçersiz ya da süresi dolmuş.';
const NO_SERVER = 'Bu adreste bir model sunucusu bulunamadı.';

/** Kullanıcıya gösterilecek tek cümle. Sunucu hiç yanıt vermediyse `status` sıfırdır. */
class AiError extends Refusal {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
  get aboutKey() {
    return this.status === 401 || this.status === 403;
  }
  /** Denenen yollardan hangisinin hatası kullanıcıya daha çok yol gösterir? */
  get weight() {
    return this.aboutKey ? 3 : this.status >= 500 || this.status === 429 ? 2 : this.status === 302 ? 1 : 0;
  }
}

export class AiLink {
  status = noLink;
  #o: Options;
  #key: ServerKey;
  #work: Promise<void> | null = null;
  #changed = 0;
  #ran = -Infinity;

  constructor(options: Options) {
    this.#o = options;
    this.#key = new ServerKey(options.vault);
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
  /** Anahtar sunucunun kendisine bağlıdır, yolu değişse de geçerli kalır. */
  async #server(url: string): Promise<Server> {
    return { url, key: await this.#key.for(new URL(url).origin) };
  }

  // Ayarlar

  /**
   * Adresi sınar, sohbet edebilen modelleri döndürür ve bağlantıyı açar.
   * Sunucu çalışıyor ama model listesi vermiyorsa null döner, kullanıcı modelin adını yazınca doğrudan o denenir.
   */
  async connect(address: string, token = '', name = ''): Promise<string[] | null> {
    const roots = aiRoots(address), typed = token.trim(), named = name.trim();
    if (!roots.length) throw new Refusal('Yapay zekâ sunucusunun adresini yapıştır.');
    if (typed && !isToken(typed)) throw new AiError(BAD_KEY, 401);
    const { origin } = new URL(roots[0]!), key = typed || (await this.#key.for(origin));
    let found: { url: string; models: string[] };
    try {
      found = await this.#first(roots, async (url) => ({ url, models: await this.#list({ url, key }) }));
    } catch (error) {
      if (!(error instanceof AiError) || error.status !== 404) throw error;
      if (!named) return null;
      found = await this.#first(roots, async (url) => ({ url, models: [await this.#probe({ url, key }, named)] }));
    }
    const { url, models } = found, { model } = this.#settings;
    if (!models.length) throw new Refusal('Sunucu açık ama yüklü bir model yok.');
    const kept = !typed || (await this.#key.keep(origin, typed));
    this.#o.records.saveSettings({ ai: { on: true, url, model: named || (models.includes(model) ? model : models[0]!) } });
    this.#report({ problem: null, note: kept ? null : NOT_KEPT });
    this.apply();
    return models;
  }
  /** Seçilebilecek modeller. Sunucu liste vermiyorsa boştur. */
  async models(): Promise<string[]> {
    try {
      return await this.#list(await this.#server(this.#settings.url));
    } catch (error) {
      if (error instanceof AiError && error.status === 404) return [];
      throw error;
    }
  }
  async leave() {
    await this.#key.clear();
    this.#o.records.saveSettings({ ai: { on: false } });
    this.apply();
  }
  /** Ayar değişince: kapatılan bölümlerin yazdıklarını siler. */
  apply() {
    const { own } = this.#o.records, { on, model, status, day, tasks } = this.#settings;
    own.external(tidy(own.state, on ? { status, day, tasks } : { status: false, day: false, tasks: false }));
    if (!on) own.setMeta('ai', undefined);
    this.#report({ ready: on && !!model, at: this.#memory.at, ...(!on && { problem: null, note: null }) });
  }

  /** Kökleri sırayla dener, ilk çalışanın sonucunu döndürür. */
  async #first<T>(roots: string[], attempt: (url: string) => Promise<T>): Promise<T> {
    let problem: AiError | null = null;
    for (const url of roots) {
      try {
        return await attempt(url);
      } catch (error) {
        // Sunucuya hiç ulaşılamıyorsa öteki yolları da ulaşılamazdır.
        if (!(error instanceof AiError) || !error.status) throw error;
        if (!problem || error.weight > problem.weight) problem = error;
      }
    }
    throw problem;
  }
  async #list(server: Server): Promise<string[]> {
    const { data } = (await this.#call(server, 'models')) as { data?: unknown };
    if (!Array.isArray(data)) throw new AiError(NO_SERVER, 404);
    return data.map((m: { id?: unknown } | null) => m?.id).filter((id): id is string => typeof id === 'string' && !NOT_CHAT.test(id));
  }
  /** Modele tek sözcük yazdırır. Yanıt geliyorsa adres, anahtar ve model doğrudur. */
  async #probe(server: Server, model: string): Promise<string> {
    const messages = [{ role: 'user', content: 'Yalnız “tamam” yaz.' }];
    const { choices } = (await this.#call(server, 'chat/completions', { model, messages, max_tokens: 20, stream: false })) as { choices?: unknown };
    if (!Array.isArray(choices)) throw new AiError(NO_SERVER, 404);
    return model;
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
  /** Aynı anda tek çalışma yapılır. `check`, sorulacak bir şey yoksa da modelin yanıt verdiğini sınar. */
  run(check = false): Promise<void> {
    return (this.#work ??= this.#run(check).finally(() => (this.#work = null)));
  }
  async #run(check: boolean) {
    const { own } = this.#o.records, pending = this.#pending(), { on, url, model } = this.#settings;
    this.#ran = this.#o.now();
    if (!pending.length && !(check && on && model)) return;
    this.#report({ busy: true, note: null });
    try {
      const server = await this.#server(url);
      if (!pending.length) {
        await this.#probe(server, model);
        own.setMeta('ai', { ...this.#memory, at: this.#o.now() } satisfies Memory);
        return this.#report({ busy: false, at: this.#memory.at, problem: null, note: 'Model yanıt veriyor, özetlenecek yeni bir şey yok' });
      }
      for (const q of pending) {
        const answer = parseAnswer(await this.#ask(server, model, q)), at = this.#o.now();
        // Cevap beklenirken ayar değiştiyse sonuç atılır.
        const { on, url: place, model: current, ...allowed } = this.#settings;
        if (!on || current !== model || place !== url) break;
        own.external(q.accept(own.state, answer, { now: at, today: dayAt(at), id: () => newId(at) }));
        own.external(tidy(own.state, allowed));
        own.setMeta('ai', { at, keys: { ...this.#memory.keys, [q.id]: q.key } } satisfies Memory);
      }
      this.#report({ busy: false, at: this.#memory.at, problem: null });
    } catch (error) {
      if (!(error instanceof Refusal)) this.#o.log?.('yapay zekâ', error);
      const lost = error instanceof AiError && error.aboutKey;
      this.#report({ busy: false, problem: error instanceof Refusal ? error.message : 'Modelden beklenmeyen bir yanıt geldi.', ...(lost && { ready: false }) });
    }
  }

  /** Kullanıcı isteyince bir nottaki işleri çıkarır. Kayıtlara dokunmaz, ne ekleneceğini kullanıcı seçer. */
  async tasksOf(id: Id): Promise<NoteTask[]> {
    const { state } = this.#o.records.own, note = state.notes[id], { on, url, model } = this.#settings;
    if (!on || !model) throw new Refusal('Önce Ayarlar’dan yapay zekâyı bağla.');
    if (!note) throw new Refusal('Bu not artık yok.');
    const server = await this.#server(url), found: NoteTask[] = [];
    for (const q of noteQuestions(state, note)) {
      const tasks = q.read(parseAnswer(await this.#ask(server, model, q)));
      if (!tasks) throw new Refusal('Model beklenen biçimde yanıt vermedi. Yeniden dene ya da satırlardan seç.');
      found.push(...tasks);
    }
    return found;
  }

  async #ask(server: Server, model: string, { system, user, schema }: Pick<Question, 'system' | 'user' | 'schema'>): Promise<string> {
    const plain = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.2, max_tokens: 2000, stream: false };
    const shaped = { ...plain, reasoning_effort: 'none', response_format: { type: 'json_schema', json_schema: { name: 'yanit', strict: true, schema } } };
    const reply = (await this.#call(server, 'chat/completions', shaped, plain)) as { choices?: { message?: { content?: unknown } }[] };
    const content = reply.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : '';
  }
  /** `simpler`, sunucu ilk isteğin seçeneklerini tanımazsa gönderilir. */
  async #call(server: Server, path: string, body?: object, simpler?: object): Promise<unknown> {
    let reply: Response;
    try {
      reply = await (this.#o.fetch ?? globalThis.fetch)(`${server.url}/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }), ...(server.key && { authorization: `Bearer ${server.key}` }) },
        // Yönlendirme izlenmez, kayıtlar yalnız kullanıcının yazdığı sunucuya gider.
        ...(body && { body: JSON.stringify(body) }), redirect: 'manual', credentials: 'omit', cache: 'no-store',
        // Büyük bir modelin belleğe yüklenmesi dakikalar sürebilir.
        signal: AbortSignal.timeout(body ? 5 * MINUTE : 10_000),
      });
    } catch (error) {
      const cause = failure(error);
      if (cause === 'redirect') throw new AiError(REDIRECTS, 302);
      throw new AiError(cause === 'certificate' ? BAD_CERTIFICATE : cause === 'timeout' ? 'Model zamanında yanıt vermedi.' : 'Yapay zekâ sunucusuna ulaşılamadı. Açık mı?', 0);
    }
    const { status, type } = reply;
    if (simpler && [400, 422, 500, 501].includes(status)) return this.#call(server, path, simpler);
    if (status === 401 || status === 403) throw new AiError(server.key ? BAD_KEY : NEEDS_KEY, status);
    if (type === 'opaqueredirect' || (status >= 300 && status < 400)) throw new AiError(REDIRECTS, 302);
    if (status === 404 || status === 405) throw new AiError(NO_SERVER, 404);
    if (!reply.ok) throw new AiError(`Model yanıt vermedi (${status}).`, status);
    try {
      const data: unknown = JSON.parse(await reply.text());
      return typeof data === 'object' && data !== null ? data : {};
    } catch {
      throw new AiError(NO_SERVER, 404);
    }
  }
}
