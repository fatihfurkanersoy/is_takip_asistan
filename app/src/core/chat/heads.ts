// Bir konu hangi Chat başlığında durur ve Asistan’a aktarılırken hangi proje önerilir? İkisi ayrı kararlardır.
// Sıra: tek konunun taşınması, kanal kuralı, metinde adı geçen proje, yapay zekânın önerisi, kanalın adı, “Diğer”.
import { freshColor, freshIcon } from '../color.ts';
import { labelName } from '../match.ts';
import type { Id, Project, ProjectIcon } from '../model.ts';
import { clean, fold, hash, wordIndex } from '../text.ts';
import type { ChatPrefs, Head, Room, TopicChoice } from './types.ts';

export const OTHER = 'other';
const other: Head = { id: OTHER, name: 'Diğer', color: '#8a97a6', icon: 'layers', projectId: null, origin: 'found' };
/** Karşılaştırılan ad: “#sensör-kartı” ile “Sensör Kartı” aynıdır. */
export const plain = (name: string) => fold(name).replace(/[#_\s.-]+/g, ' ').trim();
export const projectHead = (id: Id) => `p:${id}`;
/** İçerikten bulunan başlığın kimliği adından gelir: aynı ad ikinci kez başlık açmaz. */
export const foundHead = (name: string) => `f:${hash(plain(name))}`;

/** Başlığın yeri belirlenirken konudan bilinmesi gerekenler. */
export interface Placed { room: string; subject: string | null; choice: TopicChoice }
export type Why = 'topic' | 'room' | 'text' | 'ai' | 'name' | 'none';
export interface HeadBook {
  /** Projeler, kullanıcının başlıkları ve içerikten bulunanlar, en sonda “Diğer”. */
  list: Head[];
  get(id: string): Head;
  /** Metinde adı ya da etiketi geçen tek proje. Birden çoksa karar verilmez. */
  subject(text: string): string | null;
  place(t: Placed): { head: string; why: Why };
  /** Konunun kuralları kaldırılsaydı duracağı yer. */
  auto(t: Placed): { head: string; why: Why };
  /** `offer` başlığın bağlı olduğu projeden gelir, kullanıcı formda değiştirebilir. */
  project(t: Placed): { id: Id | null; why: 'topic' | 'room' | 'offer' | 'none' };
}
export interface HeadSource {
  projects: readonly Project[]; prefs: Pick<ChatPrefs, 'heads' | 'rooms'>;
  /** Kullanıcının açtığı ve içerikten bulunmuş başlıklar. */
  found: readonly Head[];
  room: (id: string) => Room | undefined;
}
export function headBook({ projects, prefs, found, room }: HeadSource): HeadBook {
  const renamed = new Map(prefs.heads.map((h) => [h.id, h.name])), named = <T extends Head>(h: T): T => ({ ...h, name: renamed.get(h.id) ?? h.name });
  const live = projects.filter((p) => !p.archivedAt), own = live.map((p) => named({ id: projectHead(p.id), name: p.name, color: p.color, icon: p.icon, projectId: p.id, origin: 'project' }));
  const list = [...own, ...found.filter((h) => !own.some((o) => plain(o.name) === plain(h.name))).map(named), other], byId = new Map(list.map((h) => [h.id, h]));
  const names = live.flatMap((p) => [p.name, renamed.get(projectHead(p.id)) ?? '', ...p.labels.map(labelName)].filter((n) => n.length > 2).map((n) => ({ id: projectHead(p.id), name: plain(n) })));
  // Kanal adında projenin başındaki ayırt edici sözcük yeter: “#motor-test” ile “Motor ECU”.
  const starts = live.map((p) => ({ id: projectHead(p.id), first: plain(p.name).split(' ')[0]! })).filter((x, _, all) => x.first.length >= 4 && all.filter((y) => y.first === x.first).length === 1);
  const only = (all: string[]) => { const set = new Set(all); return set.size === 1 ? all[0]! : null; };
  const subject = (text: string) => { const t = fold(text).replace(/[_-]+/g, ' '); return only(names.filter((n) => wordIndex(t, n.name) >= 0).map((n) => n.id)); };
  const roomHead = (id: string) => {
    const r = room(id);
    if (!r || r.kind === 'dm') return null;
    const name = plain(r.name), words = name.split(' ');
    return only(names.filter((n) => name === n.name || name.startsWith(`${n.name} `)).map((n) => n.id)) ?? only(starts.filter((s) => words.includes(s.first)).map((s) => s.id));
  };
  const said = (name: string) => names.find((n) => n.name === plain(name))?.id ?? list.find((h) => h.id !== OTHER && plain(h.name) === plain(name))?.id ?? (byId.has(foundHead(name)) ? foundHead(name) : null);
  const auto = (t: Placed): { head: string; why: Why } => {
    if (t.subject && byId.has(t.subject)) return { head: t.subject, why: 'text' };
    const told = t.subject?.startsWith('n:') ? said(t.subject.slice(2)) : null;
    if (told) return { head: told, why: 'ai' };
    const near = roomHead(t.room);
    return near ? { head: near, why: 'name' } : { head: OTHER, why: 'none' };
  };
  const place = (t: Placed): { head: string; why: Why } => {
    if (t.choice.head && byId.has(t.choice.head)) return { head: t.choice.head, why: 'topic' };
    const rule = prefs.rooms[t.room]?.head;
    return rule && byId.has(rule) ? { head: rule, why: 'room' } : auto(t);
  };
  const exists = (id: Id | 'none' | undefined) => id === 'none' || live.some((p) => p.id === id);
  return {
    list, subject, place, auto, get: (id) => byId.get(id) ?? other,
    project(t) {
      const mine = t.choice.project, rule = prefs.rooms[t.room]?.project;
      if (mine && exists(mine)) return { id: mine === 'none' ? null : mine, why: 'topic' };
      if (rule && exists(rule)) return { id: rule === 'none' ? null : rule, why: 'room' };
      const { projectId } = byId.get(place(t).head)!;
      return projectId ? { id: projectId, why: 'offer' } : { id: null, why: 'none' };
    },
  };
}
/** Yeni başlık: rengi ve simgesi öbürlerinden ayrılır. */
export const newHead = (id: string, name: string, origin: Head['origin'], all: readonly Head[]): Head => ({
  id, name: clean(name, 60), color: freshColor(all.map((h) => h.color)), icon: freshIcon(all.map((h) => h.icon as ProjectIcon)), projectId: null, origin,
});
/** Yapay zekânın en az iki ayrı konuda aynı adla önerdiği, daha olmayan başlıklar. Tek konuluk öneri “Diğer”de kalır. */
export function freshHeads(subjects: readonly (string | null)[], book: HeadBook): Head[] {
  const count = new Map<string, { name: string; n: number }>();
  for (const s of subjects) {
    if (!s?.startsWith('n:')) continue;
    const name = clean(s.slice(2), 60), id = foundHead(name);
    if (!plain(name) || book.auto({ room: '', subject: s, choice: {} }).head !== OTHER) continue;
    const there = count.get(id);
    count.set(id, { name: there?.name ?? name, n: (there?.n ?? 0) + 1 });
  }
  const out: Head[] = [];
  for (const [id, { name, n }] of count) if (n > 1) out.push(newHead(id, name, 'found', [...book.list.filter((h) => h.id !== OTHER), ...out]));
  return out;
}
