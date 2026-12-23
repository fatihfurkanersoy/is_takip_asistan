// Günlükte ve istatistiklerde bir seferde görünen günler: son on gün, hafta, ay ya da yıl. Kayıtlara erişimi sınırlamaz, yalnız gösterilen aralığı seçer.
import { addDays, dateOf, daysInMonth, fmtDay, makeDay, monthName, monthOf, weekOf, yearOf, type Day } from './dates.ts';

export type Span = 'days' | 'week' | 'month' | 'year';
/** İki ucu da içindedir. */
export interface Period { from: Day; to: Day }
/** Rahat taranan son günlerin sayısı. */
export const NEAR = 10;

const monthStart = (day: Day, back = 0): Day => {
  const index = yearOf(day) * 12 + monthOf(day) - 1 - back;
  return makeDay(Math.floor(index / 12), (index % 12) + 1, 1);
};
const monthEnd = (day: Day) => makeDay(yearOf(day), monthOf(day), daysInMonth(yearOf(day), monthOf(day)));
const yearEnd = (day: Day) => makeDay(yearOf(day), 12, 31);
const least = (x: Day, y: Day) => (x < y ? x : y);

/** `at` gününü içeren dönem. Bugünü geçmez. `more` öncesindeki dönemleri de katar. */
export function periodOf(span: Span, at: Day, today: Day, more = 0): Period {
  const day = least(at, today);
  if (span === 'week') return { from: addDays(weekOf(day), -7 * more), to: least(addDays(weekOf(day), 6), today) };
  if (span === 'month') return { from: monthStart(day, more), to: least(monthEnd(day), today) };
  if (span === 'year') return { from: makeDay(yearOf(day) - more, 1, 1), to: least(yearEnd(day), today) };
  return { from: addDays(day, 1 - NEAR * (more + 1)), to: day };
}
/** Önceki ya da sonraki dönemin son günü. Bugüne varınca boştur: seçim bugünü izler. */
export function shiftPeriod(span: Span, at: Day, today: Day, step: -1 | 1): Day | null {
  const { from, to } = periodOf(span, at, today);
  const next = step < 0 ? addDays(from, -1) : span === 'days' ? addDays(to, NEAR) : span === 'week' ? addDays(from, 13)
    : span === 'month' ? monthEnd(addDays(monthEnd(to), 1)) : yearEnd(addDays(yearEnd(to), 1));
  return next < today ? next : null;
}
/** “14 – 23 Aralık 2026”, yıl aşılırsa “28 Aralık 2025 – 3 Ocak 2026”. */
export function periodName({ from, to }: Period): string {
  const year = yearOf(to);
  if (from === to) return `${fmtDay(to)} ${year}`;
  const start = yearOf(from) !== year ? `${fmtDay(from)} ${yearOf(from)}` : monthOf(from) === monthOf(to) ? dateOf(from) : fmtDay(from);
  return `${start} – ${fmtDay(to)} ${year}`;
}
/** “Aralık 2026”, iki aya yayılırsa “Kasım – Aralık 2026”. */
export function monthsName({ from, to }: Period): string {
  const last = `${monthName(to)} ${yearOf(to)}`;
  if (yearOf(from) !== yearOf(to)) return `${monthName(from)} ${yearOf(from)} – ${last}`;
  return monthOf(from) === monthOf(to) ? last : `${monthName(from)} – ${last}`;
}
