// Kabul edilen önerilerden kalan kısa tercihler. Yalnız kullanıcının onayladığı seçimden öğrenilir.
// Yazılan cümle, günlük ve modelin yanıtı burada durmaz: birkaç sözcük ve seçilen iş, başlığın başı ya da kısaltmanın yazılışı durur.
import { DAY_MS, LIMITS } from './assist-limits.ts';
import { joinedKey, keywords, leadOf, normalText, piecesOf, sameWord, wordsOf } from './match.ts';
import type { Id } from './model.ts';
import { clean, fold } from './text.ts';

export type PrefKind = 'issue' | 'title' | 'word';
export interface Pref {
  id: Id; kind: PrefKind;
  /** İş: bu sözcükler birlikte geçerse. Yazım: sözcüğün kendisi. Başlıkta boştur. */
  terms: string[];
  /** Başlığın başı (“XXX | ”), sözcüğün doğru yazılışı ya da işin onaylandığı günkü adı. */
  text: string;
  iid: number | null; projectId: Id | null;
  uses: number; pinned: boolean; made: number;
  /** Son kullanıldığı an. */
  at: number;
}
export type NewPref = Pick<Pref, 'kind' | 'terms' | 'text' | 'iid' | 'projectId'>;
/** Sunucu, proje ve hesap → tercihleri. Kapsamlar birbirine karışmaz. */
export type Memory = Record<string, Pref[]>;

/** Hatırlanan en çok kapsam. Eski hesaplardan bundan sonra yalnız sabitlenen tercihler kalır. */
const SCOPES = 8, TERMS = 4;
const isPref = (x: unknown): x is Pref => {
  const p = x as Partial<Pref> | null;
  return typeof p?.id === 'string' && ['issue', 'title', 'word'].includes(p.kind!) && Array.isArray(p.terms) && p.terms.every((t) => typeof t === 'string')
    && typeof p.text === 'string' && typeof p.uses === 'number' && typeof p.made === 'number' && typeof p.at === 'number' && (p.kind !== 'issue' || Number.isSafeInteger(p.iid));
};
/** Kayıttaki tercihler. Eski ya da bozuk satır atlanır. */
export function readMemory(saved: unknown): Memory {
  if (typeof saved !== 'object' || !saved || Array.isArray(saved)) return {};
  return Object.fromEntries(Object.entries(saved).map(([scope, list]) => [scope, Array.isArray(list) ? list.filter(isPref).map((p) => ({ ...p, iid: p.iid ?? null, projectId: p.projectId ?? null, pinned: p.pinned === true })) : []]));
}
/** Uzun süredir kullanılmayan, sabitlenmemiş tercihler gider. `days` sıfırsa hiçbiri unutulmaz. */
export const expire = (list: Pref[], now: number, days: number = LIMITS.forgetDays) => (days ? list.filter((p) => p.pinned || now - p.at < days * DAY_MS) : list);

// Öğrenmek

/** Onaylanan bağlantıdan kalan sözcükler: önce işin başlığıyla ortak olanlar. Yalnız genel sözcük varsa öğrenilmez. */
export function issuePref(text: string, issue: { iid: number; title: string; projectId: Id | null }): NewPref | null {
  const topic = keywords(text), title = keywords(issue.title);
  const shared = title.filter((w) => topic.some((t) => sameWord(t, w))), own = topic.filter((w) => !title.some((t) => sameWord(t, w)));
  const terms = (shared.length > 1 ? shared : [...shared, ...own]).slice(0, TERMS).map((w) => w.raw);
  return terms.length ? { kind: 'issue', terms, text: clean(issue.title, 120), iid: issue.iid, projectId: issue.projectId } : null;
}
/** Açılan formun başlığından kalan kalıp. Başlığın kendisi saklanmaz. */
export function titlePref(title: string, projectId: Id | null): NewPref | null {
  const lead = leadOf(title);
  return lead ? { kind: 'title', terms: [], text: lead, iid: null, projectId } : null;
}
/** Kabul edilen düzeltmedeki kısaltma yazımları: “ecu” → “ECU”, “rs-485” → “RS-485”. */
export function wordPrefs(before: string, after: string): NewPref[] {
  const old = piecesOf(before), codes = wordsOf(after).filter((w) => w.code).map((w) => w.key);
  return piecesOf(after).flatMap((text): NewPref[] => {
    const key = joinedKey(text), was = codes.includes(key) && !old.includes(text) && old.find((o) => joinedKey(o) === key);
    return was ? [{ kind: 'word', terms: [was], text, iid: null, projectId: null }] : [];
  }).slice(0, 2);
}
const keyOf = (terms: string[]) => terms.flatMap(wordsOf);
const inside = (a: string[], b: string[]) => keyOf(a).every((w) => keyOf(b).some((x) => sameWord(x, w)));
/** Aynı seçimin başka sözcüklerle yazılmışı mı? */
function similar(a: Pick<Pref, keyof NewPref>, b: NewPref) {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'title') return a.text === b.text && a.projectId === b.projectId;
  if (a.kind === 'word') return joinedKey(a.text) === joinedKey(b.text);
  return a.iid === b.iid && (inside(a.terms, b.terms) || inside(b.terms, a.terms) || a.terms.filter((t) => inside([t], b.terms)).length > 1);
}
/**
 * Seçimi listeye katar. Benzeri varsa birleşir, aynı sözcükler için yapılan yeni seçim sabitlenmemiş eskisinin yerine geçer.
 * Liste doluysa en uzun süredir kullanılmayan sabitlenmemiş tercih çıkar. Hepsi sabitse yenisi eklenmez.
 */
export function learn(list: Pref[], next: NewPref, id: Id, now: number, most: number = LIMITS.memory): Pref[] {
  const there = list.find((p) => similar(p, next));
  if (there) {
    const common = next.terms.filter((t) => inside([t], there.terms)), terms = next.kind === 'issue' && common.length ? common : next.terms;
    return list.map((p) => (p === there ? { ...p, ...next, terms, uses: p.uses + 1, at: now } : p));
  }
  const kept = list.filter((p) => p.pinned || p.kind !== 'issue' || next.kind !== 'issue' || !(inside(p.terms, next.terms) && inside(next.terms, p.terms)));
  if (kept.length >= most) {
    const oldest = kept.filter((p) => !p.pinned).reduce<Pref | null>((a, p) => (!a || p.at < a.at ? p : a), null);
    if (!oldest) return list;
    kept.splice(kept.indexOf(oldest), 1);
  }
  return [{ ...next, id, uses: 1, pinned: false, made: now, at: now }, ...kept];
}
/** Kapsamın listesini yerine koyar. En son kullanılan birkaç hesap ve proje hatırlanır. */
export function keepScope(memory: Memory, scope: string, list: Pref[]): Memory {
  const all = [[scope, list] as const, ...Object.entries(memory).filter(([s]) => s !== scope)].filter(([, l]) => l.length);
  return Object.fromEntries(all.map(([s, l], i) => [s, i < SCOPES ? l : l.filter((p) => p.pinned)] as const).filter(([, l]) => l.length));
}

// Kullanmak

/** Bu metinle ilgili tercihler, en ilgili olan önce. `open` hâlâ açık olan işlerdir, kapananın tercihi kullanılmaz. */
export function relevant(list: Pref[], text: string, open: ReadonlySet<number>, projectId: Id | null, most: number = LIMITS.examples): Pref[] {
  const typed = piecesOf(text), here = keywords(text);
  const value = (p: Pref): number => {
    if (p.kind === 'title') return p.projectId === projectId ? 0.5 : 0;
    // Zaten doğru yazılmış kısaltma için örnek gerekmez.
    if (p.kind === 'word') return typed.some((w) => w !== p.text && joinedKey(w) === joinedKey(p.text)) ? 1 : 0;
    if (!open.has(p.iid!)) return 0;
    const terms = keyOf(p.terms), met = terms.filter((t) => here.some((w) => sameWord(w, t))).length;
    return met ? met / terms.length + (met === terms.length ? 1 : 0) : 0;
  };
  const found = list.map((p) => ({ p, n: value(p) })).filter((x) => x.n > 0)
    // Son kullanım sırayı etkilemez: aynı metnin isteği, tercih kullanıldı diye değişmemeli.
    .sort((a, b) => b.n - a.n || b.p.uses - a.p.uses || b.p.made - a.p.made);
  // Başlık kalıbından biri yeter, yer işlerle ilgili olanlara kalır.
  const title = found.find((x) => x.p.kind === 'title');
  return found.filter((x) => x.p.kind !== 'title' || x === title).slice(0, most).map((x) => x.p);
}
export const touch = (list: Pref[], ids: readonly Id[], now: number) => list.map((p) => (ids.includes(p.id) ? { ...p, at: now } : p));

/** Modele giden tek satır. */
export const prefLine = (p: Pref) =>
  (p.kind === 'issue' ? `“${p.terms.join(', ')}” geçince iş #${p.iid}` : p.kind === 'title' ? `Yeni iş başlığı “${p.text.trimEnd()}” ile başlar` : `“${p.terms[0]}” değil “${p.text}” yazılır`);
export const prefName = (p: Pref) => (p.kind === 'issue' ? p.terms.join(' · ') : p.kind === 'title' ? `${p.text.trimEnd()} …` : p.text);
export const prefUse = (p: Pref) => (p.kind === 'issue' ? `#${p.iid} ile eşleştir` : p.kind === 'title' ? 'Yeni işin başlığı böyle başlasın' : `“${p.terms[0]}” böyle yazılsın`);

export function searchPrefs(list: Pref[], text: string, kind: PrefKind | null): Pref[] {
  const parts = fold(normalText(text)).split(' ').filter(Boolean);
  return list.filter((p) => (!kind || p.kind === kind) && parts.every((x) => fold(`${prefName(p)} ${prefUse(p)} ${p.text}`).includes(x)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at);
}
