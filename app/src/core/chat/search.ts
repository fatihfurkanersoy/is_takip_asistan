// Arşivde arama. Bütün koşullar aynı mesajda aranır; yazarken ne Rocket.Chat’e ne modele istek gider.
import { dayAt, instant, type Day } from '../dates.ts';
import type { Id } from '../model.ts';
import { clean, escapeRegExp, fold } from '../text.ts';
import { isImage } from './message.ts';
import type { ChatQuery, Post, Room } from './types.ts';

/** Aramaya hazır mesaj: metni ve dosya adları önceden eşitlenmiştir. */
export interface Indexed {
  post: Post; text: string; names: string;
  /** Konuşmasının kimliği. Daha belirlenmediyse boştur. */
  topic: string;
}
export const searchable = (post: Post, topic = ''): Indexed => { const names = fold(post.files.map((f) => f.name).join('\n')); return { post, text: fold(post.text), names: names && `${names}\n${squeeze(names)}`, topic }; };
/** Dosya adında “T-38”, `T38_gps.csv` olarak da yazılır. */
const squeeze = (names: string) => names.replace(/[-_ ]+/g, '');
const CODED = /^\p{L}+-\d[\p{L}\d]*$/u;

/** Tırnak içindeki tam ifade, dışındaki her sözcük ayrı aranır. `v3.8`, `#428`, `.blf` olduğu gibi kalır. */
export function wordsOf(text: string): string[] {
  const out: string[] = [], rest = text.replace(/["“”]([^"“”]+)["“”]/g, (_, x: string) => (out.push(fold(clean(x))), ' '));
  out.push(...fold(rest).split(/\s+/).filter((x) => x && !/^["“”]$/.test(x)));
  return [...new Set(out)].filter(Boolean);
}
export interface SearchContext {
  me: string;
  room: (id: string) => Room | undefined;
  head: (p: Post, topic: string) => string;
  project: (p: Post, topic: string) => Id | null;
  /** Konuşması kaynak olarak saklanmış mı? */
  kept: (p: Post, topic: string) => boolean;
}
type Said = Pick<Indexed, 'text' | 'names'>;
const has = ({ text, names }: Said, w: string) => text.includes(w) || names.includes(w) || (CODED.test(w) && names.includes(squeeze(w)));
/** Hariç tutulan söz öbeği yan yana aranır, sözcükleri ek almış olabilir: “fren testi hariç”, “frenin testi” yazanı da dışlar, fren ile başka bir testi birlikte anlatanı dışlamaz. */
const refuses = (term: string): ((x: Said) => boolean) => {
  const w = wordsOf(term);
  if (w.length < 2) return (x) => w.some((y) => has(x, y));
  const near = new RegExp(w.map(escapeRegExp).join('\\p{L}*[\\s_-]+'), 'u');
  return ({ text, names }) => near.test(text) || near.test(names);
};
/** Metnin ve dosya adlarının koşulları: hepsi, en az biri, hiçbiri. */
export function wordTest(q: ChatQuery): (x: Said) => boolean {
  const all = wordsOf(q.text), any = q.any.map((g) => g.map(wordsOf)), not = q.not.map(refuses);
  return (x) => all.every((w) => has(x, w)) && any.every((g) => g.some((words) => words.every((w) => has(x, w)))) && !not.some((no) => no(x));
}
/** Sonuçta işaretlenecek sözcükler. */
export const soughtIn = (q: ChatQuery) => [...new Set([q.text, ...q.any.flat()].flatMap(wordsOf))];
const isFile = (p: Post, file: string) => p.files.some((f) => file === 'any' || (file === 'image' ? isImage(f) : fold(f.name).endsWith(`.${fold(file).replace(/^\./, '')}`)));

/** Koşulları tek tek denetleyen işlev. Ucuz olanlar önce bakılır. */
export function matcher(q: ChatQuery, ctx: SearchContext): (x: Indexed) => boolean {
  const said = wordTest(q), from = q.since ? instant(q.since) : -Infinity, to = q.until ? instant(q.until, 24 * 60) - 1 : Infinity;
  return ({ post: p, text, names, topic }) => {
    if (p.at < from || p.at > to) return false;
    if ((q.from.length && !q.from.includes(p.from)) || q.notFrom.includes(p.from)) return false;
    if ((q.rooms.length && !q.rooms.includes(p.room)) || q.notRooms.includes(p.room)) return false;
    if (q.quick === 'me' && !p.mentions.includes(ctx.me)) return false;
    if (q.quick === 'all' && !p.mentions.includes('all')) return false;
    if (q.tagged.length && !q.tagged.some((x) => p.mentions.includes(x))) return false;
    if (q.file && !isFile(p, q.file)) return false;
    if (!said({ text, names })) return false;
    if (q.quick === 'dm' || q.with.length) {
      const room = ctx.room(p.room);
      if (room?.kind !== 'dm' || (q.with.length && !q.with.some((x) => room.people.includes(x) || p.from === x))) return false;
    }
    if (q.kept && !ctx.kept(p, topic)) return false;
    if (q.heads.length && !q.heads.includes(ctx.head(p, topic))) return false;
    if (q.projects.length && !q.projects.includes(ctx.project(p, topic) ?? '')) return false;
    return true;
  };
}
export const isEmpty = (q: ChatQuery) => !clean(q.text) && !q.quick && !q.file && !q.kept && !q.since && !q.until && ![q.any, q.not, q.from, q.with, q.tagged, q.rooms, q.heads, q.projects, q.notFrom, q.notRooms].some((x) => x.length);

export type Part = 'text' | 'any' | 'not' | 'quick' | 'from' | 'with' | 'tagged' | 'rooms' | 'heads' | 'projects' | 'dates' | 'file' | 'kept';
const PARTS: Record<Part, (q: ChatQuery) => ChatQuery> = {
  quick: (q) => ({ ...q, quick: null }), tagged: (q) => ({ ...q, tagged: [] }), file: (q) => ({ ...q, file: null }), kept: (q) => ({ ...q, kept: false }), dates: (q) => ({ ...q, since: null, until: null }),
  rooms: (q) => ({ ...q, rooms: [] }), heads: (q) => ({ ...q, heads: [] }), projects: (q) => ({ ...q, projects: [] }), not: (q) => ({ ...q, not: [], notFrom: [], notRooms: [] }), any: (q) => ({ ...q, any: [] }), with: (q) => ({ ...q, with: [] }), from: (q) => ({ ...q, from: [] }), text: (q) => ({ ...q, text: '' }),
};
export const without = (q: ChatQuery, part: Part) => PARTS[part](q);
/** Hiçbir mesaj bütün koşullara uymuyorsa, tek başına kaldırılınca sonuç veren koşul. */
export function clash(all: readonly Indexed[], q: ChatQuery, ctx: SearchContext): Part | null {
  for (const part of Object.keys(PARTS) as Part[]) {
    const next = without(q, part);
    if (JSON.stringify(next) === JSON.stringify(q) || isEmpty(next)) continue;
    if (all.some(matcher(next, ctx))) return part;
  }
  return null;
}
/** Metinde bulunan yerler, soldan sağa ve üst üste binmeden. */
export function marksIn(text: string, words: readonly string[]): [from: number, to: number][] {
  const t = fold(text), found: [number, number][] = [];
  for (const w of words) for (let at = t.indexOf(w); at >= 0 && found.length < 200; at = t.indexOf(w, at + w.length)) found.push([at, at + w.length]);
  const out: [number, number][] = [];
  for (const [a, b] of found.sort((x, y) => x[0] - y[0] || y[1] - x[1])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
/** Aramanın kısa anlatımı: kayıtlı aramaya önerilen ad. */
export function describe(q: ChatQuery, name: (kind: 'person' | 'room' | 'head' | 'project', id: string) => string, day: (d: Day) => string): string {
  const parts = [
    q.quick === 'me' ? '@ben' : q.quick === 'all' ? '@all' : q.quick === 'dm' ? 'Özel' : '', ...q.from.map((x) => name('person', x)), ...q.with.map((x) => `${name('person', x)} ile`),
    ...q.tagged.map((x) => `@${x === 'all' || x === 'here' ? x : name('person', x)}`), ...q.rooms.map((x) => name('room', x)), ...q.heads.map((x) => name('head', x)), ...q.projects.map((x) => name('project', x)),
    q.kept ? 'sakladıklarım' : '', q.file === 'any' ? 'ekli' : q.file === 'image' ? 'fotoğraf' : q.file ? `.${q.file.replace(/^\./, '')}` : '', clean(q.text), ...q.any.map((g) => g.join(' ya da ')),
    q.not.length || q.notFrom.length || q.notRooms.length ? `${[...q.not, ...q.notFrom.map((x) => name('person', x)), ...q.notRooms.map((x) => name('room', x))].join(', ')} hariç` : '', q.since || q.until ? [q.since, q.until].map((x) => (x ? day(x) : '…')).join('–') : '',
  ];
  return parts.filter(Boolean).join(' + ') || 'Tüm mesajlar';
}
export const dayOf = (p: Post) => dayAt(p.at);
