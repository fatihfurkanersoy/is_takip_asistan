import { addDays, dateOf, daysInMonth, diffDays, makeDay, monthOf, weekday, weekOf, yearOf, type Day } from './dates.ts';
import type { Meeting, State } from './model.ts';
import { fold } from './text.ts';

/** Takvimde görünen tek bir toplantı günü. Tekrarlananlarda aynı kayıttan birden çok üretilir. */
export type Occurrence = Omit<Meeting, 'day'> & { day: Day };

export function occursOn(m: Meeting, day: Day): boolean {
  if (day < m.day || (m.until && day > m.until) || m.skips.includes(day)) return false;
  if (day === m.day) return true;
  const gap = diffDays(m.day, day);
  switch (m.repeat) {
    case 'weekdays': return weekday(day) < 5;
    case 'weekly': return gap % 7 === 0;
    case 'biweekly': return gap % 14 === 0;
    // Ayın 31’i olmayan aylarda son güne düşer.
    case 'monthly': return dateOf(day) === Math.min(dateOf(m.day), daysInMonth(yearOf(day), monthOf(day)));
    default: return false;
  }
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

/** Haftanın seçili gün dışındaki toplantıları, gün gün. Geçmiş günler gösterilmez. Yarın, gelecek haftada bile olsa listededir. */
export function otherDays(s: State, day: Day, today: Day): { day: Day; meetings: Occurrence[] }[] {
  const week = weekOf(day), end = addDays(week, 6), here = week === weekOf(today), tomorrow = addDays(today, 1);
  const out = new Map<Day, Occurrence[]>();
  for (const m of meetingsBetween(s, here ? today : week, here && tomorrow > end ? tomorrow : end)) {
    if (m.day !== day) out.set(m.day, [...(out.get(m.day) ?? []), m]);
  }
  return [...out].map(([day, meetings]) => ({ day, meetings }));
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
