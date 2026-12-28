// Chat tercihleri. Hesaba özeldir, mesaj arşivinin içinde şifreli durur; yedeğe ve genel ayarlara girmez.
import { clean } from '../text.ts';
import type { ChatPrefs, ChatQuery, RoomRule } from './types.ts';
import { noQuery } from './types.ts';

export const noPrefs = (): ChatPrefs => ({
  pace: 'standard', dms: true, photos: true, ai: false, aiDms: false, aiFor: null,
  cards: 2, dense: false, order: 'urgent', week: true, news: true,
  people: [], words: [], waitDays: 1, past: 6,
  offers: true, length: 30, changes: true, hush: null,
  rooms: {}, heads: [], saved: [],
});
/** Konuşma metninin gideceği sunucu. İzin buna verilir. */
export const targetOf = (url: string) => URL.parse(url)?.origin ?? url;
/** `ask` izin daha sorulmadı ya da sunucu değişti. Kapatmış olana sunucu değişti diye yeniden sorulmaz. */
export const consentOf = (p: Pick<ChatPrefs, 'ai' | 'aiFor'>, url: string): 'on' | 'off' | 'ask' => (p.aiFor === targetOf(url) ? (p.ai ? 'on' : 'off') : p.aiFor && !p.ai ? 'off' : 'ask');
const ids = (x: unknown, most = 200) => (Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === 'string' && !!v))].slice(0, most) : []);
const among = <T>(x: unknown, all: readonly T[], or: T) => (all.includes(x as T) ? (x as T) : or);
const whole = (x: unknown, least: number, most: number, or: number) => (Number.isInteger(x) ? Math.min(most, Math.max(least, x as number)) : or);
export function readQuery(saved: unknown): ChatQuery {
  const q = (typeof saved === 'object' && saved ? saved : {}) as Partial<ChatQuery>, day = (d: unknown) => (typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) ? d : null);
  const terms = (x: unknown) => ids(x, 6).map((w) => clean(w, 60)).filter(Boolean);
  return {
    ...noQuery, text: typeof q.text === 'string' ? q.text.slice(0, 300) : '', not: terms(q.not), notFrom: ids(q.notFrom), notRooms: ids(q.notRooms),
    // Bozuk bir seçenek atılsaydı kalanı aramayı sessizce daraltırdı, kümenin tamamı bırakılır.
    any: (Array.isArray(q.any) ? q.any : []).filter((x) => Array.isArray(x) && x.length > 0 && x.every((w) => typeof w === 'string' && clean(w))).slice(0, 3).map(terms),
    quick: among(q.quick, ['me', 'all', 'dm', null] as const, null), from: ids(q.from), with: ids(q.with), tagged: ids(q.tagged),
    rooms: ids(q.rooms), heads: ids(q.heads), projects: ids(q.projects), since: day(q.since), until: day(q.until), file: typeof q.file === 'string' && q.file ? q.file.slice(0, 20) : null, kept: q.kept === true,
  };
}
/** Kayıttaki tercihler. Eksik alan varsayılanı alır, tanınmayan değer atılır. */
export function readPrefs(saved: unknown): ChatPrefs {
  const p = (typeof saved === 'object' && saved ? saved : {}) as Partial<ChatPrefs>, or = noPrefs(), yes = (k: 'dms' | 'ai' | 'aiDms' | 'photos' | 'dense' | 'week' | 'news' | 'offers' | 'changes') => (typeof p[k] === 'boolean' ? p[k] : or[k]);
  const rooms: Record<string, RoomRule> = {};
  for (const [id, raw] of Object.entries(p.rooms ?? {})) {
    const r = raw as Partial<RoomRule> | null, rule: RoomRule = {
      ...(typeof r?.head === 'string' && r.head && { head: r.head }), ...(typeof r?.project === 'string' && r.project && { project: r.project }), ...(typeof r?.alias === 'string' && clean(r.alias) && { alias: clean(r.alias, 60) }),
      ...(r?.quiet === true && { quiet: true as const }), ...(typeof r?.purpose === 'string' && clean(r.purpose) && { purpose: clean(r.purpose, 200) }),
    };
    if (Object.keys(rule).length) rooms[id] = rule;
  }
  const heads = (Array.isArray(p.heads) ? p.heads : []).filter((h) => typeof h?.id === 'string' && typeof h.name === 'string' && clean(h.name)).map((h) => ({ id: h.id, name: clean(h.name, 60) }));
  const hush = Array.isArray(p.hush) && p.hush.length === 2 && p.hush.every((x) => Number.isInteger(x) && x >= 0 && x < 1440) && p.hush[0] !== p.hush[1] ? p.hush : null;
  return {
    pace: among(p.pace, ['standard', 'slow', 'paused'] as const, or.pace), dms: yes('dms'), ai: yes('ai'), aiDms: yes('aiDms'), aiFor: typeof p.aiFor === 'string' && p.aiFor ? p.aiFor : null, photos: yes('photos'),
    cards: among(p.cards, [1, 2] as const, or.cards), dense: yes('dense'), order: among(p.order, ['urgent', 'name'] as const, or.order), week: yes('week'), news: yes('news'),
    people: ids(p.people), words: ids(p.words, 50).map((w) => clean(w, 60)).filter(Boolean), waitDays: whole(p.waitDays, 1, 30, or.waitDays), past: among(p.past, [1, 3, 6] as const, or.past),
    offers: yes('offers'), length: whole(p.length, 5, 480, or.length), changes: yes('changes'), hush, rooms, heads,
    saved: (Array.isArray(p.saved) ? p.saved : []).filter((x) => typeof x?.id === 'string' && typeof x.name === 'string').slice(0, 50).map((x) => ({ id: x.id, name: clean(x.name, 80) || 'Arama', query: readQuery(x.query) })),
  };
}
/** Zilin susacağı saat mi? Gece yarısını aşan aralık da olur. */
export const isHush = (hush: ChatPrefs['hush'], minutes: number) => !!hush && (hush[0] < hush[1] ? minutes >= hush[0] && minutes < hush[1] : minutes >= hush[0] || minutes < hush[1]);
