// Kullanıcının yazdığı model sunucusuna bağlanır: bu bilgisayar (Ollama, LM Studio), yerel ağ ya da şirketin sunucusu.
// Yalnız kayıtları okur; ürettiği cümle ve öneriler çekirdekteki kurallardan geçmeden yazılmaz.
import { aiRoots } from '../core/ai-address.ts';
import type { AiEnd, AiPlace } from '../core/ai-log.ts';
import { systemOf, type PromptId } from '../core/ai-prompts.ts';
import { guessTokens } from '../core/assist.ts';
import { dayAt } from '../core/dates.ts';
import { closedRows, parseAnswer, questions, tidy, type Question } from '../core/brief.ts';
import { Refusal } from '../core/commands.ts';
import { newId } from '../core/ids.ts';
import { ASK_MAX, labelQuestions, type LabelName } from '../core/label-projects.ts';
import type { Id } from '../core/model.ts';
import { noteQuestions, type NoteTask } from '../core/notes.ts';
import { noLink, type LinkStatus, type Trial } from '../core/protocol.ts';
import { AiBook } from './ai-book.ts';
import { AiError, BAD_KEY, callAi, chatAnswer, chatBodies, longAnswer, NO_SERVER, probeBody, type Prompt, type Server } from './ai-client.ts';
import { PROBLEMS } from './assist-queue.ts';
import { isToken, NOT_KEPT, ServerKey, type Fetch, type Vault } from './outside.ts';
import type { Records } from './records.ts';

interface Options {
  records: Records; vault: Vault; now: () => number; fetch?: Fetch; onStatus?: () => void; log?: (where: string, error: unknown) => void;
  /** İşlem geçmişi ve sunucunun öğrenilen özellikleri. */
  book?: AiBook;
  /** Sunucuya yeniden bağlanıldı ya da bağlantı kesildi: bekleyen öneriler geçersizdir. */
  onConnect?: () => void;
}
interface Memory { at: number | null; keys: Record<string, string> }

const MINUTE = 60_000;
/** Kullanıcı işini bitirsin diye beklenen süre ve iki çalışma arasındaki en kısa ara. */
const QUIET = 3 * MINUTE, BETWEEN = 30 * MINUTE;
/** Sohbet için kullanılmayan modeller. */
const NOT_CHAT = /embed|rerank|whisper|minilm|diffusion|guard|\b(bge|e5|tts|clip)\b/i;
type Listed = { id: string } & Record<string, unknown>;
/** Bazı sunucular bağlam sınırını listede yazar. Standart bir alan değildir, yazmıyorsa null kalır. */
const sizeIn = (m: Listed) => ['max_model_len', 'context_length', 'context_window', 'max_context_length'].map((k) => m[k]).find((n): n is number => Number.isInteger(n) && (n as number) >= 1024) ?? null;

export class AiLink {
  status = noLink;
  #o: Options;
  #key: ServerKey;
  #book: AiBook;
  #work: Promise<void> | null = null;
  #changed = 0;
  #ran = -Infinity;
  /** Yedekten dönünce artar, önceki kayıtlar için sorulanların yanıtı yazılmaz. */
  #epoch = 0;
  /** Son bağlantı denemesinin yanıtı, yalnız “Örnekle dene” gösterir. */
  #said = '';

  constructor(options: Options) {
    this.#o = options;
    this.#key = new ServerKey(options.vault);
    this.#book = options.book ?? new AiBook(options.records, options.now);
    options.records.own.onChange(() => (this.#changed = options.now()));
    options.records.onRestore(() => (this.#epoch++));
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
  /** Öneriler de aynı sunucuya ve anahtara gider. Bağlantı kapalıysa null. */
  async access(): Promise<Server | null> {
    const { on, url, model } = this.#settings;
    return on && model ? this.#server(url) : null;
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
    this.#o.onConnect?.();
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
    this.#book.forgetServer();
    this.#o.records.saveSettings({ ai: { on: false } });
    this.apply();
    this.#o.onConnect?.();
  }
  /** Ayar değişince: kapatılan bölümlerin yazdıklarını siler. Eski bir işlem geri alınınca da dönmezler. */
  apply() {
    const { own } = this.#o.records, { on, model, status, day, tasks } = this.#settings, allowed = { status: on && status, day: on && day, tasks: on && tasks };
    own.external(tidy(own.state, allowed));
    own.cut(...closedRows(allowed));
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
    const models = data.filter((m): m is Listed => typeof m?.id === 'string' && !NOT_CHAT.test(m.id));
    this.#book.setSizes(server.url, Object.fromEntries(models.map((m) => [m.id, sizeIn(m)] as const).filter((x): x is [string, number] => x[1] !== null)));
    return models.map((m) => m.id);
  }
  /** Modele tek sözcük yazdırır. Yanıt geliyorsa adres, anahtar ve model doğrudur. */
  async #probe(server: Server, model: string, text = systemOf(this.#settings, ['probe'])): Promise<string> {
    const data = (await this.#call(server, 'chat/completions', probeBody(model, text))) as { choices?: unknown };
    if (!Array.isArray(data.choices)) throw new AiError(NO_SERVER, 404);
    this.#said = chatAnswer(data).text;
    return model;
  }
  /** Bağlantı denemesinin kaydedilmemiş metniyle sınar. Hiçbir şey yazmaz. */
  async tryProbe(text: string): Promise<Trial> {
    const server = await this.access(), started = performance.now();
    if (!server) throw new Refusal('Önce Ayarlar’dan yapay zekâyı bağla.');
    await this.#probe(server, this.#settings.model, text);
    return { lines: [this.#said.trim().slice(0, 200) || 'Sunucu yanıt verdi, metin boş'], tokens: null, ms: Math.round(performance.now() - started) };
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
    const { own } = this.#o.records, pending = this.#pending(), { on, url, model } = this.#settings, epoch = this.#epoch;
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
      const fitting = pending.filter((q) => this.#answerRoom(q));
      for (const q of fitting) {
        const answer = parseAnswer(await this.#ask(server, model, q, 'plan')), at = this.#o.now();
        // Cevap beklenirken ayar değiştiyse ya da yedekten dönüldüyse sonuç atılır.
        const { on, url: place, model: current, ...allowed } = this.#settings;
        if (epoch !== this.#epoch || !on || current !== model || place !== url) break;
        own.external(q.accept(own.state, answer, { now: at, today: dayAt(at), id: () => newId(at) }));
        own.external(tidy(own.state, allowed));
        own.setMeta('ai', { at, keys: { ...this.#memory.keys, [q.id]: q.key } } satisfies Memory);
      }
      this.#report({ busy: false, at: this.#memory.at, problem: fitting.length < pending.length ? PROBLEMS.big : null });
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
    for (const q of noteQuestions(state, note, this.#settings)) {
      const tasks = q.read(parseAnswer(await this.#ask(server, model, { ...q, job: 'notes' }, 'notes')));
      if (!tasks) throw new Refusal('Model beklenen biçimde yanıt vermedi. Yeniden dene ya da satırlardan seç.');
      found.push(...tasks);
    }
    return found;
  }

  /** Kullanıcı isteyince etiketlerden proje adlarını hazırlar. Kayıtlara dokunmaz, ne ekleneceğini kullanıcı seçer. */
  async nameLabels(labels: string[]): Promise<LabelName[]> {
    const { on, url, model } = this.#settings, asked = labels.filter((x) => typeof x === 'string').slice(0, ASK_MAX), found: LabelName[] = [];
    if (!on || !model) throw new Refusal('Önce yapay zekâyı bağla.');
    const server = await this.#server(url), projects = Object.values(this.#o.records.own.state.projects).map((p) => p.name);
    for (const q of labelQuestions(asked, projects, this.#settings)) {
      try {
        const names = q.read(parseAnswer(await this.#ask(server, model, { ...q, job: 'projects' }, 'settings')));
        if (!names) throw new Refusal('Model beklenen biçimde yanıt vermedi. Yeniden dene ya da adları kendin düzelt.');
        found.push(...names);
      } catch (error) {
        // Önceki istekte hazırlananlar kullanılır, kalan etiketlerin adı olduğu gibi durur.
        if (!found.length) throw error;
        break;
      }
    }
    return found;
  }

  /** Yanıta kalan yer. Null: soru modelin bilinen sınırına sığmıyor, gönderilmez. */
  #answerRoom({ system, user }: Pick<Prompt, 'system' | 'user'>) {
    return longAnswer(this.#book.capacity.capacity, guessTokens(system + user));
  }
  /** Her soru işlem geçmişine kısa bir satır bırakır. Sorunun ve yanıtın metni yazılmaz. */
  async #ask(server: Server, model: string, q: Prompt & { job: PromptId; records: number }, place: AiPlace): Promise<string> {
    const { now } = this.#o, at = now(), started = performance.now(), settings = this.#settings, most = this.#answerRoom(q);
    if (most === null) throw new Refusal(PROBLEMS.big);
    const { shaped, plain } = chatBodies(model, q, most);
    const write = (end: AiEnd, tokens = null as ReturnType<typeof chatAnswer>['tokens']) => this.#book.add({
      at, job: q.job, place, end, ms: Math.round(performance.now() - started), parts: [q.job], scanned: 0, sent: 0, labels: 0, prefs: 0, records: q.records, shortened: false, tokens, iid: null,
    }, settings);
    let shape: 'schema' | 'plain' = 'schema';
    try {
      const { text, tokens } = chatAnswer(await this.#call(server, 'chat/completions', shaped, plain, () => (shape = 'plain')));
      // Öneriler isteği yinelemez, hangi biçimin çalıştığını buradan bilir.
      this.#book.setShape(server.url, model, shape);
      write(text ? 'ready' : 'broken', tokens ?? { input: guessTokens(q.system + q.user), output: guessTokens(text), guessed: true });
      return text;
    } catch (error) {
      write(error instanceof AiError && error.late ? 'timeout' : 'error');
      throw error;
    }
  }
  /** `simpler`, sunucu ilk isteğin seçeneklerini tanımazsa gönderilir. */
  #call(server: Server, path: string, body?: object, simpler?: object, onSimpler?: () => void): Promise<unknown> {
    return callAi(this.#o.fetch ?? globalThis.fetch, server, path, { ...(body && { body }), ...(simpler && { simpler }), ...(onSimpler && { onSimpler }) });
  }
}
