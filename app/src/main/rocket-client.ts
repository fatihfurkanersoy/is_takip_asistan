// Rocket.Chat’e açılan tek kapı. Yalnız aşağıdaki uçlar, yalnız GET ile istenir. Mesaj yazan, okundu sayan ya da okundu durumunu geri alan bir yol bilerek yoktur.
import { RESTS } from '../core/chat/box.ts';
import { CHAT } from '../core/chat/limits.ts';
import { row } from '../core/chat/message.ts';
import { Refusal } from '../core/commands.ts';
import type { Clock } from './clock.ts';
import { BAD_CERTIFICATE, failure, type Fetch } from './outside.ts';
import { RocketQueue, type Rank, type Rest } from './rocket-queue.ts';

export interface Access { url: string; user: string; token: string }
export const READS = [
  'me', 'subscriptions.get', 'rooms.get', 'channels.history', 'groups.history', 'im.history', 'chat.getMessage', 'chat.syncMessages', 'chat.getThreadMessages', 'chat.search',
] as const;
export type Read = (typeof READS)[number];

const MINUTE = 60_000, LATER = 10 * MINUTE;
export const BAD_KEY = 'Kullanıcı kimliği ya da anahtar geçersiz.', NO_SERVER = 'Bu adreste Rocket.Chat bulunamadı.', UNREADABLE = 'Bu mesaj okunamadı.';
const REDIRECTS = 'Bu adres başka yere yönlendiriyor. Tarayıcıda açılan son adresi yapıştır.', LARGE = 'Rocket.Chat’in yanıtı beklenenden büyük.';

/**
 * Kullanıcıya gösterilecek tek cümle. `about`: sunucu, anahtar, erişilemeyen oda ya da mesaj, bu sürümde olmayan uç.
 * `wait` dolmadan sunucuya yeniden sorulmaz.
 */
export class RocketError extends Refusal {
  readonly about: 'server' | 'key' | 'message' | 'missing';
  readonly wait: number;
  constructor(message: string, about: RocketError['about'] = 'server', wait = about === 'server' ? LATER : Infinity) {
    super(message);
    this.about = about;
    this.wait = wait;
  }
}
/** Sunucunun verdiği süre: saniye, tarih ya da milisaniye cinsinden an. */
function told(headers: Headers, now: number): number | null {
  const after = headers.get('retry-after')?.trim(), reset = Number(headers.get('x-ratelimit-reset') ?? NaN), server = Date.parse(headers.get('date') ?? '') || now;
  const waits = [
    after && /^\d+$/.test(after) ? Number(after) * 1000 : after ? Date.parse(after) - server : NaN,
    // Bazı vekil sunucular anı saniyeyle yazar.
    Number.isFinite(reset) && reset > 0 ? (reset < 1e11 ? reset * 1000 : reset) - server : NaN,
  ].filter((x) => Number.isFinite(x) && x > 0 && x <= 24 * 60 * MINUTE);
  return waits.length ? Math.max(...waits) : null;
}

export interface ClientOptions { clock: Clock; fetch?: Fetch | undefined; load?: () => unknown; save?: (rests: Rest[]) => void; gap?: number; window?: number; random?: () => number }
interface Ask { rank?: Rank; signal?: AbortSignal | undefined }

export class RocketClient {
  readonly queue: RocketQueue;
  #o: ClientOptions;
  /** Sunucu saati ile bu bilgisayarın saati arasındaki fark. */
  #skew = new Map<string, number>();

  constructor(options: ClientOptions) {
    this.#o = options;
    this.queue = new RocketQueue(options);
  }
  /** Sunucunun saatiyle şu an. Hiç yanıt gelmediyse bu bilgisayarınki. */
  serverNow(url: string) {
    return this.#o.clock.now() + (this.#skew.get(url) ?? 0);
  }
  get(access: Access, path: Read, query: Record<string, string> = {}, { rank = 'user', signal }: Ask = {}): Promise<unknown> {
    if (!READS.includes(path)) throw new Error('Bu uç kullanılamaz.');
    const search = new URLSearchParams(query).toString();
    return this.queue.add(access.url, path, rank, async () => {
      const reply = await this.#ask(access, path, `${access.url}/api/v1/${path}?${search}`, 'application/json', signal);
      const text = await this.#body(reply, CHAT.body).then((x) => new TextDecoder().decode(x));
      try {
        return JSON.parse(text) as unknown;
      } catch {
        // Bilinmeyen adreste sunucu kendi sayfasını döndürür: uç bu sürümde yoktur ya da adres Rocket.Chat değildir.
        throw new RocketError(NO_SERVER, path === 'me' || path === 'chat.getMessage' ? 'server' : 'missing');
      }
    }, { key: `${access.user} ${path}?${search}`, signal });
  }
  /** Mesaja eklenmiş dosya. Yol sunucunun kendi dosya klasöründe olmalıdır, yönlendirme izlenmez. */
  file(access: Access, path: string, { signal }: Ask = {}): Promise<{ type: string; data: Uint8Array }> {
    if (!/^\/file-upload\/[\w.-]+\/[^/?#]+$/.test(path)) throw new Error('Bu dosya yolu kullanılamaz.');
    return this.queue.add(access.url, 'file', 'user', async () => {
      const reply = await this.#ask(access, 'file', access.url + path, 'image/*', signal);
      return { type: (reply.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase(), data: await this.#body(reply, CHAT.photo) };
    }, { key: `${access.user} ${path}`, signal });
  }

  async #ask({ url, user, token }: Access, route: string, address: string, accept: string, signal?: AbortSignal): Promise<Response> {
    const { queue } = this;
    let reply: Response;
    try {
      reply = await (this.#o.fetch ?? globalThis.fetch)(address, {
        method: 'GET', headers: { 'X-User-Id': user, 'X-Auth-Token': token, accept },
        // Yönlendirme izlenmez, anahtar yalnız kullanıcının yazdığı sunucuya gider.
        redirect: 'manual', credentials: 'omit', cache: 'no-store', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(CHAT.timeout)]) : AbortSignal.timeout(CHAT.timeout),
      });
    } catch (error) {
      if (signal?.aborted) throw new RocketError('İstek iptal edildi.', 'message');
      const cause = failure(error);
      if (cause === 'network' || cause === 'timeout') queue.strike(url, null, 'lost');
      throw new RocketError(cause === 'redirect' ? REDIRECTS : cause === 'certificate' ? BAD_CERTIFICATE : `${RESTS.lost}.`);
    }
    const { status, type, headers } = reply, date = Date.parse(headers.get('date') ?? ''), now = this.#o.clock.now();
    if (Number.isFinite(date)) this.#skew.set(url, Math.abs(date - now) < 1500 ? 0 : date - now);
    const wait = told(headers, now);
    if (status === 429) {
      queue.strike(url, wait, 'busy');
      throw new RocketError(`${RESTS.busy}.`, 'server', wait ?? MINUTE);
    }
    if (headers.get('x-ratelimit-remaining')?.trim() === '0' && wait) queue.press(url, route, { route: wait });
    if (status === 401) throw new RocketError(BAD_KEY, 'key');
    if (type === 'opaqueredirect' || (status >= 300 && status < 400)) throw new RocketError(REDIRECTS, route === 'file' ? 'message' : 'server');
    if (status >= 500) {
      queue.strike(url, wait, 'error');
      throw new RocketError(`${RESTS.error} (${status}).`);
    }
    queue.calm(url);
    if (reply.ok) return reply;
    const why = String(row(await reply.json().catch(() => null)).errorType ?? '');
    if (status === 404 && !why && route !== 'chat.getMessage' && route !== 'file') throw new RocketError(NO_SERVER, 'missing');
    // Eski sürümler zorunlu saydığı alan için 400 verir, odaya erişim yoksa da. Oda sorunu ayrıca denetlenir.
    throw new RocketError(UNREADABLE, 'message');
  }
  /** Sınırı aşan gövde bellekte biriktirilmez. */
  async #body(reply: Response, most: number): Promise<Uint8Array> {
    if (Number(reply.headers.get('content-length') ?? 0) > most) throw new RocketError(LARGE, 'message');
    if (!reply.body) return new Uint8Array(await reply.arrayBuffer());
    const parts: Uint8Array[] = [];
    let size = 0;
    try {
      for await (const part of reply.body as unknown as AsyncIterable<Uint8Array>) {
        size += part.length;
        if (size > most) throw new RocketError(LARGE, 'message');
        parts.push(part);
      }
    } catch (error) {
      throw error instanceof RocketError ? error : new RocketError(`${RESTS.lost}.`);
    }
    return Buffer.concat(parts);
  }
}
