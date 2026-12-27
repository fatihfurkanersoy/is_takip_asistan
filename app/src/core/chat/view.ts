// Gün özetinin düzeni: hangi konu görünür, hangisi öne çıkar, hangi sütunda durur. Mesaj metni taşımaz, yalnız konudan çıkarılmış bilgiyi dizer.
import { addDays, clock, dayAt, dayShort, diffDays, fmtShort, instant, weekOf, type Day } from '../dates.ts';
import { inviteDay } from '../calendar.ts';
import type { ChatLink, Id, State } from '../model.ts';
import { fold } from '../text.ts';
import { OTHER } from './heads.ts';
import type { Action, ChatPrefs, Column, Head, Quick, Topic, TopicChoice, When } from './types.ts';

/** Ekrana giden tek eylem. `key` konunun, `ref` onaylanınca kurulacak bağın kimliğidir. */
export interface ChatItem extends Action {
  key: string; ref: Id; room: string; topic: string;
  /** Chat başlığı ve Asistan’a aktarırken önerilen proje. */
  head: string; project: Id | null;
  from: string; tags: Topic['tags']; mine: boolean; followed: boolean;
  /** Konunun ilk ve son mesajı, kaç mesajı olduğu. */
  first: number; last: number; count: number;
  version: string; by: 'rule' | 'ai';
  /** Kullanıcının önemli saydığı kişi ya da sözcük geçiyor, ya da kanal sessiz. */
  loved: boolean; quiet: boolean;
  /** Konuşmada fotoğraf var. */
  photo: boolean;
}
export const topicKey = (room: string, topic: string) => `${room}/${topic}`;
/** Onaylanan kaydın bağı. Hesap, oda, konuşma ve eylemin sabit kimliğinden gelir; tarih ya da başlık değişse de aynıdır. */
export const linkId = (account: string, room: string, topic: string, action: string) => `${account}/${room}/${topic}/${action}`;

const TWO_DAYS = 2;
/** Gelişmelerin göründüğü ilk gün: önceki bakış günü, en az dünden beri. İlk okumanın sınırından önceye gitmez. */
export const newsFrom = (today: Day, before: Day | null, floor: Day): Day => { const y = addDays(today, 1 - TWO_DAYS), from = before && before < y ? before : y; return from < floor ? floor : from; };
const over = (w: When, now: number) => (w.start === null ? w.day < dayAt(now) : instant(w.day, w.end ?? w.start + 30) <= now);
/** Takip edilen konunun biten toplantısı satırında durur, öne çıkmaz ve haftanın tarihlerine girmez. */
const isOver = (i: Pick<Action, 'kind' | 'when'>, now: number) => i.kind === 'meeting' && !!i.when && over(i.when, now);

/** Konu özette durur mu? Açık iş yaşı yüzünden kapanmaz. Biten toplantı ve eski gelişme aramada kalır. */
export function isLive(t: Pick<Topic, 'actions' | 'last'>, now: number, from: Day): boolean {
  return t.actions.some((a) => liveAction(a, t.last, now, from));
}
function liveAction(a: Action, last: number, now: number, from: Day) {
  const recent = dayAt(last) >= from;
  if (a.kind === 'task' && a.state === 'open') return true;
  if (a.when && a.column === 'dates') return !over(a.when, now) || (a.kind !== 'meeting' && recent && a.when.day >= dayAt(now));
  return recent;
}
/** Geçilen, çözülen ve yalnız kaynak olarak saklanan konu, durumu aynı kaldıkça görünmez. Yeni istek, tarih ya da dosya sürümü gelince geri döner. */
export const isPut = (t: Pick<Topic, 'sign'>, c: TopicChoice) => (c.state === 'skipped' || c.state === 'solved' || c.state === 'kept') && c.sign === t.sign;

export interface ItemContext {
  now: number; from: Day; prefs: ChatPrefs;
  head: (t: Topic & { choice: TopicChoice }) => string; project: (t: Topic & { choice: TopicChoice }) => Id | null;
  account: string;
  /** Konudaki yazarlar ve sözcükler tercihe uyuyor mu? */
  loved: (t: Topic) => boolean;
  photo: (t: Topic) => boolean;
}
export function itemsOf(t: Topic & { choice: TopicChoice }, x: ItemContext): ChatItem[] {
  if (isPut(t, t.choice)) return [];
  const followed = t.choice.state === 'followed';
  return t.actions.filter((a) => followed || liveAction(a, t.last, x.now, x.from)).map((a) => ({
    ...a, key: topicKey(t.room, t.id), ref: linkId(x.account, t.room, t.id, a.id), room: t.room, topic: t.id, head: x.head(t), project: x.project(t), from: a.sources[0] ?? t.id, tags: t.tags, mine: t.mine, followed,
    first: t.first, last: t.last, count: t.count, version: t.version, by: t.by, loved: x.loved(t), quiet: !!x.prefs.rooms[t.room]?.quiet, photo: x.photo(t),
  }));
}

// Zaman ve etiket

const at = (w: When, now: number) => {
  const today = dayAt(now), name = w.day === today ? 'Bugün' : w.day === addDays(today, 1) ? 'Yarın' : fmtShort(w.day);
  return w.start === null ? name : `${name} · ${clock(w.start)}`;
};
export const whenText = at;
/** Son günü ya da saati geçmiş açık iş. */
export const isPast = (i: Pick<ChatItem, 'when' | 'column' | 'state' | 'kind'>, now: number) => i.kind === 'task' && i.state === 'open' && !!i.when && i.column === 'dates' && over(i.when, now);
/** “6 Çar · 16:00”, haftanın teslimlerinde. */
export const stopText = (w: When) => ({ day: `${Number(w.day.slice(8))} ${dayShort(w.day)}`, time: w.start === null ? 'Son gün' : clock(w.start) });
/** Satırın solundaki kısa etiket. */
export function labelOf(i: Pick<ChatItem, 'when' | 'badge' | 'column' | 'waits' | 'at' | 'state' | 'kind'>, now: number): string | null {
  if (i.state === 'off') return 'İptal';
  if (i.when && i.column === 'dates' && i.state !== 'unsure') return i.kind === 'task' && over(i.when, now) ? `${at(i.when, now)} geçti` : at(i.when, now);
  const days = i.column === 'mine' && i.waits ? diffDays(dayAt(i.at), dayAt(now)) : 0, age = days === 1 ? 'dünden' : `${days} gündür`;
  if (i.badge) return days > 0 ? `${i.badge} · ${age}` : i.badge;
  return days > 0 ? age.replace('dünden', 'Dünden') : null;
}

// Onaylanan kayıtlar

/** Onaylanan toplantının, görevin ya da notun şimdiki durumu. `changed` kaynakta yeni gün, saat ya da yer var. `off` iptal edildi. `lost` kaydı kullanıcı sildi. */
export type LinkState = 'none' | 'kept' | 'changed' | 'off' | 'lost';
export function linkState(s: Pick<State, 'chatLinks' | 'tasks' | 'meetings' | 'notes'>, i: Pick<ChatItem, 'ref' | 'when' | 'place' | 'state' | 'kind'>): { state: LinkState; link: ChatLink | null } {
  const link = s.chatLinks[i.ref] ?? null;
  if (!link) return { state: 'none', link };
  const table = link.kind === 'task' ? s.tasks : link.kind === 'meeting' ? s.meetings : s.notes;
  // Seriden yalnız davetin günü silindiyse kaydı yok demektir, serinin öbür günleri ona ait değildir.
  if (!table[link.record] || (link.kind === 'meeting' && !inviteDay(s.meetings[link.record]!, link))) return { state: 'lost', link };
  if (link.kind === 'note') return { state: 'kept', link };
  if (i.state === 'off') return { state: link.kind === 'meeting' && !link.keptAt ? 'off' : 'kept', link };
  const w = i.when, moved = !!w && i.state !== 'unsure' && (w.day !== link.day || (w.start ?? null) !== link.start || (w.end !== null && w.end !== link.end) || (link.kind === 'meeting' && !!i.place && i.place !== link.place));
  return { state: moved ? 'changed' : 'kept', link };
}

// Sıralama

export interface Layout {
  /** `cards` üstteki kartlar. `late` onlara sığmayan ama beklememesi gerekenler: değişen, bugün olan, günü geçen ve önceki günlerden açık kalan. `waiting` kalanı. */
  cards: ChatItem[]; late: ChatItem[]; waiting: ChatItem[];
  /** Haftanın teslimleri: çizgide görünenler ve bütün tarihler. */
  stops: ChatItem[]; dates: ChatItem[];
  rows: { head: Head; mine: ChatItem[]; dates: ChatItem[]; news: ChatItem[] }[];
  topics: number;
}
export interface LayoutContext { now: number; quick: Quick | null; heads: readonly Head[]; prefs: Pick<ChatPrefs, 'cards' | 'order' | 'waitDays' | 'news' | 'week' | 'changes' | 'offers'>; state: Pick<State, 'chatLinks' | 'tasks' | 'meetings' | 'notes'> }

/** Öne çıkma sırası, küçük olan önce. Sonsuz olan üst kartta görünmez. */
export function rankOf(i: ChatItem, { now, prefs, state }: Pick<LayoutContext, 'now' | 'prefs' | 'state'>): number {
  const today = dayAt(now), link = linkState(state, i).state, days = i.when ? diffDays(today, i.when.day) : Infinity;
  if (link === 'changed' || link === 'off') return prefs.changes ? 0 : 8;
  if (link === 'kept' || i.quiet || i.state === 'done') return Infinity;
  if (i.kind === 'meeting') return !prefs.offers || isOver(i, now) ? Infinity : days <= 0 ? 1 : days === 1 ? 4 : days <= 7 ? 6 : Infinity;
  if (i.kind === 'note') return i.state === 'unsure' && i.mine && days >= 0 && days <= 7 ? 8 : Infinity;
  if (days <= 0) return 2;
  if (i.waits && diffDays(dayAt(i.at), today) >= prefs.waitDays) return 3;
  if (i.loved) return 3.5;
  return days === 1 ? 5 : days <= 3 ? 6 : i.waits ? 7 : 9;
}
/** Bu sıraya kadar olan iş kapalı bir listenin arkasında kalmaz. */
const PRESSING = 3;
/** Kartlara sığmayanların dökümü: “5 geciken · 2 bugün bitiyor · 3 dünden açık”. */
export function pileText(list: readonly ChatItem[], { now, state }: Pick<LayoutContext, 'now' | 'state'>): string {
  const n = [0, 0, 0, 0, 0, 0], today = dayAt(now);
  for (const i of list) {
    const link = linkState(state, i).state;
    n[link === 'changed' || link === 'off' ? 0 : i.kind === 'meeting' ? 1 : isPast(i, now) ? 2 : i.when && i.when.day <= today ? 3 : diffDays(dayAt(i.at), today) <= 1 ? 4 : 5]!++;
  }
  return ['kaynakta değişti', 'toplantı', 'geciken', 'bugün bitiyor', 'dünden açık', 'günlerdir açık'].flatMap((name, k) => (n[k] ? [`${n[k]} ${name}`] : [])).join(' · ');
}
const passes = (i: ChatItem, quick: Quick | null) => !quick || i.tags[quick];
export function arrange(items: readonly ChatItem[], x: LayoutContext): Layout {
  const all = items.filter((i) => passes(i, x.quick) && (x.prefs.news || i.column !== 'news' || linkState(x.state, i).state !== 'none' || i.followed)), rank = new Map(all.map((i) => [i, rankOf(i, x)]));
  const time = (i: ChatItem) => (i.when ? instant(i.when.day, i.when.start ?? 0) : Infinity);
  // Sıra eşitse doğrudan etiketlenen, sonra önce beklemeye başlayan ve tarihi yakın olan.
  const urgent = [...all].sort((a, b) => rank.get(a)! - rank.get(b)! || Number(b.loved) - Number(a.loved) || time(a) - time(b) || a.at - b.at);
  const front = urgent.filter((i) => rank.get(i)! < Infinity), cards = front.filter((i) => rank.get(i)! <= 7).slice(0, x.prefs.cards);
  const today = dayAt(x.now), end = addDays(weekOf(today), 6), dates = all.filter((i) => i.when && i.column === 'dates' && i.state !== 'done' && i.when.day >= today && !isOver(i, x.now)).sort((a, b) => time(a) - time(b) || a.at - b.at);
  // Çizgi önce benim teslimlerimi gösterir, her günden bir tane. Yer kalırsa öbür tarihler.
  const near = dates.filter((i) => i.when!.day <= (diffDays(today, end) < 2 ? addDays(end, 7) : end)), own = near.filter((i) => i.kind === 'task'), one = own.filter((i, k) => own.findIndex((y) => y.when!.day === i.when!.day) === k);
  const stops = x.prefs.week ? [...new Set([...one, ...own, ...near.filter((i) => i.state !== 'unsure' && !cards.includes(i))])].slice(0, 3).sort((a, b) => time(a) - time(b)) : [];
  const byHead = new Map<string, ChatItem[]>();
  for (const i of all) byHead.set(i.head, [...(byHead.get(i.head) ?? []), i]);
  const column = (list: ChatItem[], c: Column) => list.filter((i) => i.column === c).sort((a, b) => (c === 'dates' ? time(a) - time(b) : 0) || rank.get(a)! - rank.get(b)! || (c === 'news' ? b.last - a.last : a.at - b.at));
  const order = new Map(x.heads.map((h, n) => [h.id, n]));
  const rows = x.heads.filter((h) => byHead.has(h.id)).map((head) => { const list = byHead.get(head.id)!; return { head, mine: column(list, 'mine'), dates: column(list, 'dates'), news: column(list, 'news'), rank: Math.min(...list.map((i) => rank.get(i)!)) }; });
  // Kaba sıra: bugün ilgi isteyen, yakında isteyen, yalnız bilgi. Aynı sıradakiler yerinde kalır, liste her yenilemede oynamaz.
  const tier = (n: number) => (n <= 3.5 ? 0 : n <= 9 ? 1 : 2);
  rows.sort((a, b) => Number(a.head.id === OTHER) - Number(b.head.id === OTHER) || (x.prefs.order === 'name' ? a.head.name.localeCompare(b.head.name, 'tr') : tier(a.rank) - tier(b.rank)) || order.get(a.head.id)! - order.get(b.head.id)!);
  const rest = front.filter((i) => !cards.includes(i));
  return { cards, late: rest.filter((i) => rank.get(i)! <= PRESSING), waiting: rest.filter((i) => rank.get(i)! > PRESSING), stops, dates, rows: rows.map(({ rank: _, ...r }) => r), topics: new Set(all.map((i) => i.key)).size };
}
/** Önemli kişi ya da sözcük. Yalnız sırayı etkiler, aramayı daraltmaz. */
export const isLoved = (prefs: Pick<ChatPrefs, 'people' | 'words'>, authors: Iterable<string>, text: string) => { const t = fold(text); return [...authors].some((a) => prefs.people.includes(a)) || prefs.words.some((w) => t.includes(fold(w))); };
