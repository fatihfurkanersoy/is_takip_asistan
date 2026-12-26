// Model sunucusuna giden tek istek. Özetler (ai-link.ts) ile öneriler (assist-link.ts) aynı kapıdan geçer.
import type { Tokens } from '../core/ai-log.ts';
import { Refusal } from '../core/commands.ts';
import { BAD_CERTIFICATE, failure, type Fetch } from './outside.ts';

export interface Server { url: string; key: string | null }

const MINUTE = 60_000;
export const REDIRECTS = 'Bu adres başka yere yönlendiriyor. Sunucunun API adresini yapıştır.';
const NEEDS_KEY = 'Bu sunucu erişim anahtarı istiyor.';
export const BAD_KEY = 'Erişim anahtarı geçersiz ya da süresi dolmuş.', NO_SERVER = 'Bu adreste bir model sunucusu bulunamadı.';
const NO_REPLY = 'Yapay zekâ sunucusuna ulaşılamadı. Açık mı?';
export const LATE = 'Yapay zekâ API’si zaman aşımına uğradı.';

/** Kullanıcıya gösterilecek tek cümle. Sunucu hiç yanıt vermediyse `status` sıfırdır. */
export class AiError extends Refusal {
  readonly status: number;
  /** Sunucunun `Retry-After` ile istediği bekleme, milisaniye. */
  readonly wait: number;
  readonly late: boolean;
  constructor(message: string, status: number, { wait = 0, late = false } = {}) {
    super(message);
    this.status = status;
    this.wait = wait;
    this.late = late;
  }
  get aboutKey() {
    return this.status === 401 || this.status === 403;
  }
  /** Denenen yollardan hangisinin hatası kullanıcıya daha çok yol gösterir? */
  get weight() {
    return this.aboutKey ? 3 : this.status >= 500 || this.status === 429 ? 2 : this.status === 302 ? 1 : 0;
  }
}
/** Sunucunun istediği bekleme: saniye ya da tarih. */
function waitOf({ headers }: Response): number {
  const text = headers.get('retry-after')?.trim() ?? '', seconds = Number(text);
  return !text ? 0 : Number.isFinite(seconds) ? Math.max(0, seconds) * 1000 : Math.max(0, (Date.parse(text) || 0) - Date.now());
}

interface Options {
  /** Varsa POST ile gönderilir. */
  body?: object;
  /** Sunucu ilk isteğin seçeneklerini tanımazsa bir kez bu gönderilir. Öneriler bunu kullanmaz, aynı isteği yinelemez. */
  simpler?: object;
  /** Sunucu sade isteği kabul ettiyse çağrılır. */
  onSimpler?: () => void;
  /** Dışarıdan vazgeçilebilir. */
  signal?: AbortSignal;
}
export async function callAi(fetch: Fetch, server: Server, path: string, { body, simpler, onSimpler, signal }: Options = {}): Promise<unknown> {
  // Büyük bir modelin belleğe yüklenmesi dakikalar sürebilir.
  const limit = AbortSignal.timeout(body ? 5 * MINUTE : 10_000);
  let reply: Response;
  try {
    reply = await fetch(`${server.url}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }), ...(server.key && { authorization: `Bearer ${server.key}` }) },
      // Yönlendirme izlenmez, kayıtlar yalnız kullanıcının yazdığı sunucuya gider.
      ...(body && { body: JSON.stringify(body) }), redirect: 'manual', credentials: 'omit', cache: 'no-store', signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
  } catch (error) {
    const cause = failure(error);
    if (cause === 'redirect') throw new AiError(REDIRECTS, 302);
    throw new AiError(cause === 'certificate' ? BAD_CERTIFICATE : cause === 'timeout' ? LATE : NO_REPLY, 0, { late: cause === 'timeout' });
  }
  const { status, type } = reply;
  if (simpler && [400, 422, 500, 501].includes(status)) {
    const answer = await callAi(fetch, server, path, { body: simpler, ...(signal && { signal }) });
    onSimpler?.();
    return answer;
  }
  if (status === 401 || status === 403) throw new AiError(server.key ? BAD_KEY : NEEDS_KEY, status);
  if (type === 'opaqueredirect' || (status >= 300 && status < 400)) throw new AiError(REDIRECTS, 302);
  if (status === 404 || status === 405) throw new AiError(NO_SERVER, 404);
  if (!reply.ok) throw new AiError(status === 429 ? 'Yapay zekâ API’si istek sınırına ulaştı (429).' : `Yapay zekâ API’si hata verdi (${status}).`, status, { wait: waitOf(reply) });
  let text: string;
  try {
    text = await reply.text();
  } catch (error) {
    const late = failure(error) === 'timeout';
    throw new AiError(late ? LATE : NO_REPLY, 0, { late });
  }
  try {
    const data: unknown = JSON.parse(text);
    return typeof data === 'object' && data !== null ? data : {};
  } catch {
    throw new AiError(NO_SERVER, 404);
  }
}

export interface Prompt { system: string; user: string; schema: object }
/** İsteğin iki biçimi: yanıtın şemasıyla ve şemayı tanımayan sunucular için sade. */
export function chatBodies(model: string, { system, user, schema }: Prompt, most: number) {
  const plain = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.2, max_tokens: most, stream: false };
  return { plain, shaped: { ...plain, reasoning_effort: 'none', response_format: { type: 'json_schema', json_schema: { name: 'yanit', strict: true, schema } } } };
}
/** Bağlantı denemesi: tek sözcük yazdırır, şema ve sistem metni taşımaz. */
export const probeBody = (model: string, content: string) => ({ model, messages: [{ role: 'user', content }], max_tokens: 20, stream: false });
/** Özet ve nottan görev çıkarmada yanıta ayrılan en çok ve en az token. Düşünerek yanıtlayan modele de yer kalır. */
const LONG_ANSWER = 2000;
export const LEAST_ANSWER = 200;
/** Sınırı bilinen modelde yanıt kalan yeri aşmaz. En az yer de kalmıyorsa null: istek gönderilmez, çünkü bazı sunucular sığmayan yönergeyi haber vermeden keser. */
export function longAnswer(capacity: number | null, tokens: number): number | null {
  const most = capacity ? Math.min(LONG_ANSWER, capacity - tokens) : LONG_ANSWER;
  return most < LEAST_ANSWER ? null : most;
}
const count = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : null);
/** Yanıtın metni ve varsa sunucunun ölçtüğü tüketim. */
export function chatAnswer(data: unknown): { text: string; tokens: Tokens | null } {
  const { choices, usage } = data as { choices?: { message?: { content?: unknown } }[]; usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } };
  const content = Array.isArray(choices) ? choices[0]?.message?.content : null, input = count(usage?.prompt_tokens), output = count(usage?.completion_tokens);
  return { text: typeof content === 'string' ? content : '', tokens: input === null || output === null ? null : { input, output, guessed: false } };
}
