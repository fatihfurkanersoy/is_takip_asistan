// Rocket.Chat bağlantısı: bağlantısı saklanan mesajın metnini, göndereni ve gününü okur.
// Ağa rocket-client.ts üzerinden çıkar: yalnız GET gider, mesaj yazan ya da okundu sayan bir yol bilerek yoktur.
import { Refusal } from '../core/commands.ts';
import type { Id } from '../core/model.ts';
import { noLink, type LinkStatus } from '../core/protocol.ts';
import { fillMessage, serverUrl, toMessage, unread, type ChatMessage } from '../core/rocket.ts';
import { realClock } from './clock.ts';
import { isToken, NOT_KEPT, ServerKey, type Fetch, type Vault } from './outside.ts';
import type { Records } from './records.ts';
import { BAD_KEY, NO_SERVER, RocketClient, RocketError, UNREADABLE, type Access, type Read } from './rocket-client.ts';
import { Resting } from './rocket-queue.ts';

interface Options {
  records: Records; vault: Vault; now: () => number; fetch?: Fetch; onStatus?: () => void; log?: (where: string, error: unknown) => void;
  /** Bütün Rocket.Chat isteklerinin ortak kapısı. Verilmezse beklemesiz bir tane kurulur. */
  client?: RocketClient;
  /** Başka hesaba geçildi ya da bağlantı kesildi. */
  onAccount?: () => void;
}

const LATER = 10 * 60_000, NO_KEY = 'Rocket.Chat’in verdiği kullanıcı kimliğini ve anahtarı yaz.';

export class RocketLink {
  status = noLink;
  #o: Options;
  #client: RocketClient;
  #key: ServerKey;
  #kept = true;
  #work: Promise<void> | null = null;
  /** Okunamayan mesajın yeniden sorulabileceği an. */
  #later = new Map<Id, number>();

  constructor(options: Options) {
    this.#o = options;
    this.#client = options.client ?? new RocketClient({ clock: realClock(options.now), fetch: options.fetch, gap: 0, window: 0 });
    this.#key = new ServerKey(options.vault);
    options.records.own.onChange(() => void this.#start());
    options.records.onRestore(() => {
      this.#later.clear();
      this.#report(noLink);
    });
  }
  get #settings() {
    return this.#o.records.settings.rocket;
  }
  #report(patch: Partial<LinkStatus>) {
    this.status = { ...this.status, ...patch };
    this.#o.onStatus?.();
  }
  async #access(url: string): Promise<Access | null> {
    const [user, token] = (await this.#key.for(url))?.split(' ') ?? [];
    return user && token ? { url, user, token } : null;
  }

  /** Açık bağlantının kimliği. Chat eşitlemesi de bunu kullanır. */
  async access(): Promise<Access | null> {
    const { on, url } = this.#settings;
    return on ? this.#access(url) : null;
  }
  /** Sunucu anahtarı reddetti: yeniden bağlanana kadar kimse sormaz. */
  refuse() {
    this.#report({ ready: false, busy: false, problem: `${BAD_KEY} Yeniden bağlan.` });
  }

  /** Adresi ve anahtarı sınar, bağlanır, bekleyen mesajları okur. İkisi de boşsa o sunucu için kayıtlı olan kullanılır. */
  async connect(address: string, user: string, token: string) {
    const url = serverUrl(address), typed = [user.trim(), token.trim()] as const;
    if (!url) throw new Refusal('Rocket.Chat’in adresini yapıştır.');
    const access = typed.some(Boolean) ? { url, user: typed[0], token: typed[1] } : await this.#access(url);
    if (!access?.user || !access.token) throw new Refusal(NO_KEY);
    if (![access.user, access.token].every(isToken)) throw new RocketError(BAD_KEY, 'key');
    const before = await this.access(), me = (await this.#get(access, 'me').catch((error) => {
      throw error instanceof RocketError && error.about === 'message' ? new RocketError(NO_SERVER) : error;
    })) as { username?: unknown } | null;
    if (typeof me?.username !== 'string') throw new RocketError(NO_SERVER);
    if (typed.some(Boolean)) this.#kept = await this.#key.keep(url, typed.join(' '));
    this.#o.records.saveSettings({ rocket: { on: true, url, name: me.username } });
    this.#report({ ready: true, problem: null });
    if (before?.url !== url || before.user !== access.user || before.token !== access.token) this.#o.onAccount?.();
    await this.read();
  }
  /** Saklanan mesajlar kalır, yalnız anahtar silinir. Süren okumanın yanıtı atılır. */
  async leave() {
    this.#o.records.saveSettings({ rocket: { on: false } });
    this.#later.clear();
    this.#kept = true;
    this.#report(noLink);
    this.#o.onAccount?.();
    await this.#key.clear();
  }

  #pending() {
    const { on, url } = this.#settings, now = this.#o.now();
    return on ? unread(this.#o.records.own.state, url).filter((m) => (this.#later.get(m.id) ?? 0) <= now) : [];
  }
  /** Verilen mesajlar, süre dolmadan ya da kullanıcı istemeden yeniden sorulmaz. */
  #wait(time: number, messages = this.#pending()) {
    for (const m of messages) this.#later.set(m.id, this.#o.now() + time);
  }
  /** Her dakika çağrılır. Okunacak mesaj yoksa sunucuya gidilmez. */
  async tick() {
    const { on, url } = this.#settings;
    if (on && !this.status.ready && !this.status.problem) this.#report((await this.#access(url)) ? { ready: true } : { problem: NO_KEY });
    await this.#start();
  }
  /** Kullanıcı isteyince: daha önce okunamayanlar da yeniden sorulur. */
  async read() {
    await this.#work;
    this.#later.clear();
    await this.#start(true);
  }
  /** Aynı anda tek okuma yapılır, okurken eklenen mesaj da ona katılır. */
  #start(always = false): Promise<void> {
    if (this.#work || !(always ? this.#settings.on : this.#pending().length)) return this.#work ?? Promise.resolve();
    return (this.#work = this.#read().catch((error) => {
      this.#o.log?.('rocket.chat', error);
      this.#wait(LATER);
      this.#report({ busy: false, problem: 'Mesaj okunurken beklenmeyen bir sorun oluştu.' });
    }).finally(() => (this.#work = null)));
  }
  async #read() {
    const { own } = this.#o.records, { url } = this.#settings, access = await this.#access(url);
    if (!access) {
      this.#wait(Infinity);
      return this.#report({ ready: false, busy: false, problem: NO_KEY });
    }
    this.#report({ ready: true, busy: true, problem: null });
    for (let m; (m = this.#pending()[0]); ) {
      const found = await this.#message(access, m.msgId);
      // Okurken bağlantı kesildiyse ya da değiştiyse sonuç atılır.
      if (!this.#settings.on || this.#settings.url !== url) return this.#report({ busy: false });
      if (!(found instanceof RocketError)) own.external(fillMessage(own.state, m.id, found, access.user));
      else if (found.about === 'message') this.#wait(Infinity, [m]);
      else {
        // Sunucunun kendisi yanıt vermiyorsa öteki mesajlar da bekler.
        this.#wait(found.wait);
        const lost = found.about === 'key';
        return this.#report({ busy: false, problem: lost ? `${BAD_KEY} Yeniden bağlan.` : found.message, ...(lost && { ready: false }) });
      }
    }
    const missing = unread(own.state, url).length;
    this.#report({ busy: false, note: missing ? `${missing} mesaj okunamadı: silinmiş ya da o odaya erişimin yok.` : this.#kept ? null : NOT_KEPT });
  }
  async #message(access: Access, msgId: string): Promise<ChatMessage | RocketError> {
    try {
      return toMessage(await this.#get(access, 'chat.getMessage', { msgId })) ?? new RocketError(UNREADABLE, 'message');
    } catch (error) {
      if (error instanceof RocketError) return error;
      // Sunucu daha önce bekletmişti, süresi dolmadan istek gönderilmedi.
      if (error instanceof Resting) return new RocketError(error.message, 'server', error.until - this.#o.now());
      throw error;
    }
  }
  #get(access: Access, path: Read, query: Record<string, string> = {}) {
    return this.#client.get(access, path, query);
  }
}
