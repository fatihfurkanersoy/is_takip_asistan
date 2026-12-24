// Yapay zekânın yerel defteri: kabul edilen tercihler, işlem geçmişi ve sunucunun öğrenilen özellikleri.
// Üçü ayrı anahtarlarda durur, biri temizlenince öbürleri ve kullanıcının kayıtları etkilenmez.
import { expire, keepScope, learn, readMemory, touch, type NewPref, type Pref } from '../core/ai-memory.ts';
import { readLog, trimLog, type AiEnd, type AiLog, type AiRow, type Tokens } from '../core/ai-log.ts';
import { promptVersion, systemOf, type PromptBook } from '../core/ai-prompts.ts';
import { newId } from '../core/ids.ts';
import type { Id } from '../core/model.ts';
import type { AiContext } from '../core/protocol.ts';
import type { Records } from './records.ts';

const MEMORY = 'aiMemory', LOG = 'aiLog', SERVER = 'aiServer';
/** Bir sonuç, kendisinden daha belirleyici olanın yerine geçmez: bağlanan iş sonradan “geçildi” olmaz. */
const RANK: Partial<Record<AiEnd, number>> = { linked: 5, applied: 4, opened: 3, skipped: 2, seen: 1 };
const rank = (end: AiEnd) => RANK[end] ?? 0;

/** Modelin bağlam sınırı ve hangi istek biçimini tanıdığı. Sunucu ya da model değişince baştan öğrenilir. */
interface Facts { url: string; sizes: Record<string, number>; shapes: Record<string, 'schema' | 'plain'> }
export type NewRow = Omit<AiRow, 'id' | 'version' | 'tokens'> & { tokens: Tokens | null };

export class AiBook {
  #records: Records;
  #now: () => number;

  constructor(records: Records, now: () => number) {
    this.#records = records;
    this.#now = now;
  }
  get #own() {
    return this.#records.own;
  }

  // Tercihler

  prefs(scope: string): Pref[] {
    return expire(readMemory(this.#own.getMeta(MEMORY))[scope] ?? [], this.#now(), this.#records.settings.ai.forget);
  }
  #keep(scope: string, list: Pref[]) {
    this.#own.setMeta(MEMORY, keepScope(readMemory(this.#own.getMeta(MEMORY)), scope, list));
  }
  /** Onaylanan bir seçimden kalan tercihler. Kullanıcı hatırlamayı kapattıysa hiçbir şey saklanmaz. */
  learn(scope: string, news: (NewPref | null)[]) {
    if (!this.#records.settings.ai.remember) return;
    const before = this.prefs(scope), list = news.reduce((l, p) => (p ? learn(l, p, newId(this.#now()), this.#now()) : l), before);
    if (list !== before) this.#keep(scope, list);
  }
  used(scope: string, ids: Id[]) {
    if (ids.length) this.#keep(scope, touch(this.prefs(scope), ids, this.#now()));
  }
  pin(scope: string, id: Id, pinned: boolean) {
    this.#keep(scope, this.prefs(scope).map((p) => (p.id === id ? { ...p, pinned, at: this.#now() } : p)));
  }
  forget(scope: string, id: Id) {
    this.#keep(scope, this.prefs(scope).filter((p) => p.id !== id));
  }
  /** Yalnız bu hesap ve projenin tercihleri gider. */
  forgetAll(scope: string) {
    this.#keep(scope, []);
  }

  // İşlem geçmişi

  get log(): AiLog {
    return trimLog(readLog(this.#own.getMeta(LOG)), this.#now());
  }
  #write(log: AiLog) {
    this.#own.setMeta(LOG, trimLog(log, this.#now()));
  }
  /** Modele giden her istek için bir satır. Yönergenin metni sürümüyle bir kez saklanır, doldurulmuş hâli saklanmaz. */
  add(row: NewRow, prompts: PromptBook): Id {
    const id = newId(this.#now()), version = promptVersion(prompts, row.parts), { rows, texts, last } = this.log, text = texts[version] ?? systemOf(prompts, row.parts);
    this.#write({ rows: [{ ...row, id, version }, ...rows], texts: { ...texts, [version]: text }, last: row.tokens ? { ...row.tokens, at: row.at } : last });
    return id;
  }
  /** Kullanıcı öneriyle ne yaptı? */
  end(id: Id, end: AiEnd, more: Partial<Pick<AiRow, 'job' | 'iid'>> = {}) {
    const log = this.log, row = log.rows.find((r) => r.id === id);
    if (row && rank(end) > rank(row.end)) this.#write({ ...log, rows: log.rows.map((r) => (r === row ? { ...r, end, ...more } : r)) });
  }
  /** Yalnız geçmiş silinir. Son isteğin ölçümü bağlam ekranı için durur. */
  clearLog() {
    this.#write({ rows: [], texts: {}, last: this.log.last });
  }

  // Sunucu

  #facts(url: string): Facts {
    const saved = this.#own.getMeta<Partial<Facts>>(SERVER);
    return { url, sizes: {}, shapes: {}, ...(saved?.url === url && saved) };
  }
  /** Sunucunun söylediği bağlam sınırı. Söylemediyse null, tahmin edilmez. */
  sizeOf(url: string, model: string): number | null {
    return this.#facts(url).sizes[model] ?? null;
  }
  /** Modelin bağlamı: kullanıcı yazdıysa onunki, yoksa sunucunun söylediği. */
  get capacity(): Pick<AiContext, 'capacity' | 'from'> {
    const { capacity, url, model } = this.#records.settings.ai, told = this.sizeOf(url, model);
    return capacity ? { capacity, from: 'user' } : { capacity: told, from: told ? 'server' : null };
  }
  setSizes(url: string, sizes: Record<string, number>) {
    this.#own.setMeta(SERVER, { ...this.#facts(url), sizes });
  }
  shapeOf(url: string, model: string): 'schema' | 'plain' | null {
    return this.#facts(url).shapes[model] ?? null;
  }
  setShape(url: string, model: string, shape: 'schema' | 'plain') {
    const facts = this.#facts(url);
    if (facts.shapes[model] !== shape) this.#own.setMeta(SERVER, { ...facts, shapes: { ...facts.shapes, [model]: shape } });
  }
  forgetServer() {
    this.#own.setMeta(SERVER, undefined);
  }
}
