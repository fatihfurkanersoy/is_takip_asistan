import { addDays, dateOf, daysInMonth, diffDays, makeDay, monthOf, weekday, weekOf, yearOf, type Day } from './dates.ts';
import type { ChatLink, Meeting, Repeat, State } from './model.ts';
import { fold } from './text.ts';

/** Takvimde görünen tek bir toplantı günü. Tekrarlananlarda aynı kayıttan birden çok üretilir. */
export type Occurrence = Omit<Meeting, 'day'> & { day: Day };

const PERIOD = { weekly: 7, biweekly: 14 } as const;
/** Gün, `first` gününde başlayan tekrarın düzenine uyuyor mu? Bitişe ve atlanan günlere bakmaz. */
function fits(repeat: Repeat | null, first: Day, day: Day): boolean {
  if (day <= first) return day === first;
  switch (repeat) {
    case 'weekdays': return weekday(day) < 5;
    case 'weekly': case 'biweekly': return diffDays(first, day) % PERIOD[repeat] === 0;
    // Ayın 31’i olmayan aylarda son güne düşer.
    case 'monthly': return dateOf(day) === Math.min(dateOf(first), daysInMonth(yearOf(day), monthOf(day)));
    default: return false;
  }
}
/** Toplantının takvimdeki hâli. Kullanıcının onayladığı kayıt o arada değiştiyse bununla anlaşılır. */
export const meetingSign = (m: Meeting) => JSON.stringify([m.day, m.start, m.duration, m.place, m.repeat, m.until, m.skips]);
export const occursOn = (m: Meeting, day: Day) => fits(m.repeat, m.day, day) && !(m.until && day > m.until) && !m.skips.includes(day);

/** Chat’ten alınan davetin takvimdeki günü. Serinin o günü silindiyse ya da kalmadıysa boştur, yerine başka bir gün tahmin edilmez. */
export function inviteDay(m: Meeting, x: Pick<ChatLink, 'spot' | 'day'>): Day | null {
  const day = x.spot ?? x.day;
  return !m.repeat ? m.day : day && occursOn(m, day) ? day : null;
}

const monthsOf = (day: Day) => yearOf(day) * 12 + monthOf(day) - 1;
function inMonth(months: number, date: number): Day {
  const year = Math.floor(months / 12), month = (months % 12) + 1;
  return makeDay(year, month, Math.min(date, daysInMonth(year, month)));
}
export interface Moved {
  day: Day; until: Day | null; skips: Day[];
  /** Eski günün yeni yeri. Seride karşılığı yoksa gün olduğu gibi kalır, yerine başka bir tekrar geldiyse boş döner. */
  at(day: Day): Day | null;
}
/**
 * Serinin `from` günü `to` gününe alınınca ya da tekrarı değişince serinin yeni düzeni.
 * Günlere bağlı kayıtlar aynı tekrarda kalır: ayın 31’inden 30’una alınan seride şubatın kaydı yine şubatın son günündedir.
 */
export function moveSeries(m: Meeting, repeat: Repeat | null, from: Day, to: Day): Moved {
  const shift = diffDays(from, to), same = repeat === m.repeat;
  if (same && !shift) return { day: m.day, until: m.until, skips: m.skips, at: (day) => day };
  const base = addDays(m.day, shift), months = monthsOf(to) - monthsOf(from), date = dateOf(to), hidden: Day[] = [];
  let first = base;
  if (!repeat || from === m.day) first = to;
  else if (repeat === 'weekdays') first = addDays(base, weekday(base) > 4 ? 7 - weekday(base) : 0);
  // Kural değişince düzenlenen gün yeni düzende de yerindedir.
  else if (repeat !== 'monthly') first = same ? base : addDays(to, -Math.floor(diffDays(base, to) / PERIOD[repeat]) * PERIOD[repeat]);
  if (repeat === 'monthly') {
    let month = same ? monthsOf(m.day) + months : monthsOf(base);
    if (!same && inMonth(month, date) < base) month++;
    first = inMonth(month, date);
    // Serinin günü ilk ayında yoksa bir önceki aydan başlar, orada görünmez.
    if (dateOf(first) < date) hidden.push((first = inMonth(month - 1, date)));
  }
  const on = (day: Day) => fits(m.repeat, m.day, day);
  const at = (day: Day) => {
    if (!on(day)) return shift && fits(repeat, first, day) ? null : day;
    if (!same) return day === from && !on(to) ? to : day;
    return repeat === 'weekdays' ? day : repeat === 'monthly' ? inMonth(monthsOf(day) + months, date) : addDays(day, shift);
  };
  // Son tekrar da öbürleri gibi taşınır, bitişin dışında kalmaz.
  let last = m.until;
  while (last && last > m.day && !on(last)) last = addDays(last, -1);
  const end = same && last ? at(last) : null, until = end && m.until && end > m.until ? end : m.until;
  const skips = m.skips.map(at).filter((day) => day !== null && day !== to) as Day[];
  return { day: first, until, skips: [...new Set([...skips, ...hidden])], at };
}
const inOrder = (a: Occurrence, b: Occurrence) =>
  a.day.localeCompare(b.day) || a.start - b.start || a.duration - b.duration || a.id.localeCompare(b.id);

export function meetingsBetween(s: State, from: Day, to: Day): Occurrence[] {
  const out: Occurrence[] = [];
  const all = Object.values(s.meetings);
  for (let day = from; day <= to; day = addDays(day, 1)) for (const m of all) if (occursOn(m, day)) out.push({ ...m, day });
  return out.sort(inOrder);
}
/** Toplantının o gününe “katıldım” dendi mi. */
export const attended = (m: Occurrence) => !!m.attended?.includes(m.day);
export const meetingsOn = (s: State, day: Day) => meetingsBetween(s, day, day);

/** Haftanın seçili gün dışındaki günleri ve toplantıları. Geçmiş günler gösterilmez, toplantısı olmayan gün boş durur. Yarın, gelecek haftada bile olsa listededir. */
export function otherDays(s: State, day: Day, today: Day): { day: Day; meetings: Occurrence[] }[] {
  const week = weekOf(day), end = addDays(week, 6), here = week === weekOf(today), tomorrow = addDays(today, 1);
  const from = here ? today : week, to = here && tomorrow > end ? tomorrow : end, all = Map.groupBy(meetingsBetween(s, from, to), (m) => m.day);
  return Array.from({ length: diffDays(from, to) + 1 }, (_, i) => addDays(from, i)).filter((x) => x !== day).map((x) => ({ day: x, meetings: all.get(x) ?? [] }));
}

/** Daha önce yazılmış konumlar, en yenisi önce. */
export function placesOf(s: State): string[] {
  const out = new Map<string, string>();
  for (const { place } of Object.values(s.meetings).sort((a, b) => b.createdAt - a.createdAt)) if (place && !out.has(fold(place))) out.set(fold(place), place);
  return [...out.values()];
}

export const monthGrid = (day: Day): Day[] => {
  const first = makeDay(yearOf(day), monthOf(day), 1);
  const start = addDays(first, -weekday(first));
  const cells = weekday(first) + daysInMonth(yearOf(day), monthOf(day));
  return Array.from({ length: Math.ceil(cells / 7) * 7 }, (_, i) => addDays(start, i));
};

/** Ayın hücresine sığan `room` satırı toplantılarla teslimler paylaşır: ikisi de varsa ikisine de yer kalır. */
export function share(meetings: number, ends: number, room: number): [meetings: number, ends: number] {
  const kept = Math.min(ends, Math.floor(room / 2)), shown = Math.min(meetings, room - kept);
  return [shown, Math.min(ends, room - shown)];
}

interface Span { start: number; duration: number }
interface Lane { lane: number; of: number }

/** Haftada görünen saatler: 08:00 – 21:00. Dışarıda toplantı varsa ona kadar uzar, baş hep çift saattir. */
export function hourRange(items: readonly Span[]): [first: number, last: number] {
  return [
    Math.min(8, ...items.map((m) => Math.floor(m.start / 120) * 2)),
    Math.min(24, Math.max(21, ...items.map((m) => Math.ceil((m.start + m.duration) / 60)))),
  ];
}

/** Aynı anda olan toplantıları yan yana şeritlere yerleştirir. Girdi başlangıca göre sıralı olmalı. `least` dakikadan kısa olan o kadar yer tutar. */
export function lanes<T extends Span>(items: readonly T[], least = 0): (T & Lane)[] {
  const out: (T & Lane)[] = [];
  let cluster: typeof out = [], ends: number[] = [];
  const close = () => {
    for (const x of cluster) x.of = ends.length;
    out.push(...cluster);
    cluster = [];
    ends = [];
  };
  for (const item of items) {
    if (cluster.length && item.start >= Math.max(...ends)) close();
    let lane = ends.findIndex((end) => end <= item.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = item.start + Math.max(item.duration, least);
    cluster.push({ ...item, lane, of: 1 });
  }
  close();
  return out;
}

/**
 * Kısa toplantının kutusunu `need` dakikaya kadar büyütür: önce altındaki boşluğa, yetmezse üstündekine.
 * Kutu başka toplantıya ve görünen saatlerin dışına taşmaz. Toplantının kendi saati değişmez.
 */
export function roomy<T extends Span & Lane>(items: readonly T[], need: (item: T) => number, from: number, to: number): (T & { top: number; end: number })[] {
  const touches = (a: Lane, b: Lane) => a.lane * b.of < (b.lane + 1) * a.of && b.lane * a.of < (a.lane + 1) * b.of;
  const out: (T & { top: number; end: number })[] = [];
  items.forEach((item, i) => {
    const { start, duration } = item, wanted = Math.max(duration, need(item));
    const below = Math.min(to, ...items.slice(i + 1).filter((x) => touches(x, item)).map((x) => x.start));
    const above = Math.max(from, ...out.filter((x) => touches(x, item)).map((x) => x.end));
    const end = Math.max(Math.min(start + wanted, below), Math.min(start + duration, to));
    out.push({ ...item, top: Math.min(start, Math.max(above, end - wanted)), end });
  });
  return out;
}
