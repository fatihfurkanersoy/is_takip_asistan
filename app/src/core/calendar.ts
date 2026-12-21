import { addDays, dateOf, daysInMonth, diffDays, makeDay, monthOf, weekday, yearOf, type Day } from './dates.ts';
import type { Meeting, State } from './model.ts';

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
export const meetingsOn = (s: State, day: Day) => meetingsBetween(s, day, day);

export const monthGrid = (day: Day): Day[] => {
  const first = makeDay(yearOf(day), monthOf(day), 1);
  const start = addDays(first, -weekday(first));
  const cells = weekday(first) + daysInMonth(yearOf(day), monthOf(day));
  return Array.from({ length: Math.ceil(cells / 7) * 7 }, (_, i) => addDays(start, i));
};

/** Aynı anda olan toplantıları yan yana şeritlere yerleştirir. Girdi başlangıca göre sıralı olmalı. */
export function lanes<T extends { start: number; duration: number }>(items: readonly T[]): (T & { lane: number; of: number })[] {
  const out: (T & { lane: number; of: number })[] = [];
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
    ends[lane] = item.start + item.duration;
    cluster.push({ ...item, lane, of: 1 });
  }
  close();
  return out;
}
