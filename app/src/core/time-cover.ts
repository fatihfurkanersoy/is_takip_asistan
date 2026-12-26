// Hangi günler GitLab’la ne zaman karşılaştırıldı? Aralıklar birbirinin üstüne binmez, en yeni gün sondadır.
import { addDays, diffDays, type Day } from './dates.ts';

export interface Cover { from: Day; to: Day; at: number }
type Range = [from: Day, to: Day];

/** Aralığı yeni kontrol zamanıyla ekler. Eski aralıkların dışarıda kalan uçları durur. */
export function cover(all: readonly Cover[], from: Day, to: Day, at: number): Cover[] {
  const rest = all.flatMap((c) => [
    ...(c.from < from ? [{ ...c, to: c.to < from ? c.to : addDays(from, -1) }] : []), ...(c.to > to ? [{ ...c, from: c.from > to ? c.from : addDays(to, 1) }] : []),
  ]);
  const out: Cover[] = [];
  for (const c of [...rest, { from, to, at }].sort((a, b) => a.from.localeCompare(b.from))) {
    const last = out.at(-1);
    if (last && last.at === c.at && addDays(last.to, 1) === c.from) last.to = c.to;
    else out.push({ ...c });
  }
  return out;
}
/** Aralığın `since` anından beri kontrol edilmemiş bölümleri, en yenisi önce. Her biri en çok `most` gündür. */
export function staleIn(all: readonly Cover[], from: Day, to: Day, since: number, most: number): Range[] {
  const gaps: Range[] = [];
  let day = from;
  for (const c of all) {
    if (c.at < since || c.to < day || c.from > to) continue;
    if (c.from > day) gaps.push([day, addDays(c.from, -1)]);
    day = addDays(c.to, 1);
  }
  if (day <= to) gaps.push([day, to]);
  return gaps.reverse().flatMap(([a, b]) => pieces(a, b, most));
}
/** Uzun aralığın parçaları, en yenisi önce. */
export function pieces(from: Day, to: Day, most: number): Range[] {
  const out: Range[] = [];
  for (let end = to; end >= from; end = addDays(end, -most)) out.push([diffDays(from, end) < most ? from : addDays(end, 1 - most), end]);
  return out;
}
/** Aralığın bir gününe en son ne zaman bakıldı? */
export const lastCheck = (all: readonly Cover[], from: Day, to: Day): number | null => Math.max(...all.filter((c) => c.to >= from && c.from <= to).map((c) => c.at), 0) || null;
/** Aralığın en eski kontrolü. Hiç kontrol edilmemiş bir günü varsa null. */
export function checkedAt(all: readonly Cover[], from: Day, to: Day): number | null {
  const met = all.filter((c) => c.to >= from && c.from <= to);
  return staleIn(met, from, to, -Infinity, 100_000).length ? null : Math.min(...met.map((c) => c.at));
}
