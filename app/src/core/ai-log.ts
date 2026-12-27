// Yapay zekâ işlemlerinin kısa yerel geçmişi. Yalnız ne zaman, nereden, ne kadar sürede ve nasıl bittiği durur.
// Günlük metni, isteğin gövdesi, modelin yanıtı ve anahtar buraya yazılmaz; geçmiş modele de gitmez.
import type { PromptId } from './ai-prompts.ts';
import { LIMITS } from './assist-limits.ts';
import type { Id } from './model.ts';

/** İsteğin çıktığı ekran. Özetler kendiliğinden hazırlanır, Planım’da görünür. */
export type AiPlace = 'log' | 'quick' | 'notes' | 'plan' | 'chat' | 'settings';
export type AiEnd = 'ready' | 'nothing' | 'linked' | 'applied' | 'seen' | 'opened' | 'skipped' | 'broken' | 'timeout' | 'error' | 'cancelled';
export const PLACE_NAMES: Record<AiPlace, string> = { log: 'Çalışma Günlüğü', quick: 'Hızlı ekle', notes: 'Notlar', plan: 'Planım', chat: 'Chat', settings: 'Ayarlar' };
export const END_NAMES: Record<AiEnd, string> = {
  ready: 'Hazır', nothing: 'Öneri yok', linked: 'Bağlandı', applied: 'Uygulandı', seen: 'İncelendi', opened: 'Form açıldı', skipped: 'Geçildi',
  broken: 'Yanıt okunamadı', timeout: 'Yanıt yok', error: 'Hata', cancelled: 'Vazgeçildi',
};
export const FAILED: readonly AiEnd[] = ['broken', 'timeout', 'error'];

export interface Tokens {
  input: number; output: number;
  /** Sunucu ölçüm göndermediyse true, sayılar o zaman yaklaşıktır. */
  guessed: boolean;
}
export interface AiRow {
  id: Id; at: number; job: PromptId; place: AiPlace; end: AiEnd;
  /** Yanıtın gelmesi ne kadar sürdü, milisaniye. */
  ms: number;
  /** Yönergelerin sürümü ve hangilerinin birlikte gittiği. */
  version: string; parts: PromptId[];
  /** Yerelde taranan işler ve gerçekten modele gönderilen işler, etiketler, tercihler, kayıtlar. */
  scanned: number; sent: number; labels: number; prefs: number; records: number;
  shortened: boolean; tokens: Tokens | null;
  /** Önerilen ya da bağlanan işin numarası. */
  iid: number | null;
}
export interface AiLog {
  rows: AiRow[];
  /** Sürüm → o sürümdeki yönergelerin metni. */
  texts: Record<string, string>;
  /** Son isteğin tüketimi. Geçmiş temizlenince de durur. */
  last: (Tokens & { at: number }) | null;
}
export const noLog = (): AiLog => ({ rows: [], texts: {}, last: null });

const isTokens = (x: unknown): x is Tokens => { const t = x as Partial<Tokens> | null; return Number.isFinite(t?.input) && Number.isFinite(t?.output); };
const isRow = (x: unknown): x is AiRow => {
  const r = x as Partial<AiRow> | null;
  return typeof r?.id === 'string' && Number.isFinite(r.at) && Number.isFinite(r.ms) && r.place! in PLACE_NAMES && r.end! in END_NAMES && typeof r.job === 'string' && Array.isArray(r.parts);
};
/** Kayıttaki geçmiş. Tanınmayan satır atlanır, eksik sayı sıfır sayılır. */
export function readLog(saved: unknown): AiLog {
  const l = (typeof saved === 'object' && saved ? saved : {}) as { [K in keyof AiLog]?: unknown }, count = (n: unknown) => (Number.isFinite(n) ? (n as number) : 0);
  return {
    rows: (Array.isArray(l.rows) ? l.rows : []).filter(isRow).map((r) => ({
      ...r, version: r.version ?? '', scanned: count(r.scanned), sent: count(r.sent), labels: count(r.labels), prefs: count(r.prefs), records: count(r.records),
      shortened: r.shortened === true, tokens: isTokens(r.tokens) ? r.tokens : null, iid: r.iid ?? null,
    })),
    texts: typeof l.texts === 'object' && l.texts ? (l.texts as Record<string, string>) : {},
    last: isTokens(l.last) ? (l.last as AiLog['last']) : null,
  };
}
/** Otuz günden eskiler, sınırı aşanlar ve artık kullanılmayan yönerge metinleri gider. En yeni satır başta durur. */
export function trimLog(log: AiLog, now: number): AiLog {
  const rows = log.rows.filter((r) => now - r.at < LIMITS.logFor && r.at <= now + 60_000).slice(0, LIMITS.logRows), used = new Set(rows.map((r) => r.version));
  return { rows, texts: Object.fromEntries(Object.entries(log.texts).filter(([v]) => used.has(v))), last: log.last };
}

export interface LogFilter { days: 0 | 1 | 7; job: PromptId | null; place: AiPlace | null; end: AiEnd | 'failed' | null; speed: 'fast' | 'slow' | null }
export const EVERY_ROW: LogFilter = { days: 0, job: null, place: null, end: null, speed: null };
/** İki saniyeden kısa süren hızlı, sekiz saniyeyi aşan yavaştır. */
export const SPEED = { fast: 2_000, slow: 8_000 } as const;
/** `since` bugünün başladığı andır. */
export function filterLog(rows: AiRow[], f: LogFilter, since: number): AiRow[] {
  const from = f.days ? since - (f.days - 1) * 86_400_000 : -Infinity;
  return rows.filter((r) => r.at >= from && (!f.job || r.job === f.job) && (!f.place || r.place === f.place) && (!f.end || (f.end === 'failed' ? FAILED.includes(r.end) : r.end === f.end))
    && (!f.speed || (f.speed === 'fast' ? r.ms < SPEED.fast : r.ms > SPEED.slow)));
}
/** “1,4 sn” ya da “340 ms”. */
export const shortMs = (ms: number) => (ms < 950 ? `${Math.round(ms / 10) * 10} ms` : `${(ms / 1000).toFixed(ms < 9_950 ? 1 : 0).replace('.', ',')} sn`);
