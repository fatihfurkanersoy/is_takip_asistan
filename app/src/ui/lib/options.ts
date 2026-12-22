import { clock, fmtSpan } from '../../core/dates.ts';
import type { Meeting, Repeat } from '../../core/model.ts';
export const REPEATS: [Repeat | '', string][] = [
  ['', 'Tekrarlanmaz'], ['weekdays', 'Hafta içi her gün'], ['weekly', 'Her hafta'], ['biweekly', 'İki haftada bir'], ['monthly', 'Her ay'],
];
export const repeatName = (r: Repeat | null) => REPEATS.find(([id]) => id === r)?.[1] ?? '';
/** Toplantı kutusunun ekran okuyucuya söylenen adı. */
export const spoken = (m: Pick<Meeting, 'start' | 'title' | 'place'>) => `${clock(m.start)} ${m.title}${m.place ? `, ${m.place}` : ''}`;
const SPANS = [15, 30, 45, 60, 90, 120, 180];
/** Hazır süreler. Farklı bir süre yazıldıysa o da listede yer alır. */
export const spans = (current: number) =>
  [...new Set([...SPANS, current])].sort((x, y) => x - y).map((n) => [n, fmtSpan(n)] as const);
