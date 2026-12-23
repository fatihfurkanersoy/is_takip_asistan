// Ekip planının çizim kuralları: hangi günler görünür, çubuk nerede başlar, yazısı nereye sığar.
// Ölçüler verilen genişliğe göre pikseldir. Ekranı bilmez, başka bir zaman çizelgesi de aynı işlevleri kullanabilir.
import { addDays, dateOf, dayShort, diffDays, fmtDay, fmtShort, MONTHS, monthOf, weekday, weekOf, yearOf, type Day } from './dates.ts';
import type { TeamIssue } from './team.ts';

/** Seçilebilen ölçekler, gün olarak. “3 ay” tam haftalarla on üç haftadır. */
export const SCALES = [[7, '1 hafta'], [14, '2 hafta'], [21, '3 hafta'], [28, '4 hafta'], [56, '8 hafta'], [91, '3 ay']] as const;
export const START_SCALE = 21;

/** Günler çizelgede sayıdır: yatay konum günün kesri kadar kayabilir. */
const ORIGIN: Day = '2000-01-03';
export const numberOf = (day: Day) => diffDays(ORIGIN, day);
export const dayOf = (n: number): Day => addDays(ORIGIN, Math.floor(n));

/** Çizelgenin görünen parçası. */
export interface Track {
  /** Sol kenardaki gün. */
  at: number;
  days: number;
  /** Günlerin alanı, piksel. */
  width: number;
}
const x = (t: Track, n: number) => ((n - t.at) / t.days) * t.width;

/** Taze açılışta ve “Bugün” denince sol kenardaki gün. Bir iki haftalık ölçek bu haftadan, uzunları geçen haftadan başlar. */
export const homeOf = (today: Day, days: number) => numberOf(weekOf(today)) - (days > 14 ? 7 : 0);

/** Yatay kaydırmanın uçları: en eski açılış ile en uzak son tarih hep içeridedir. */
export function reachOf(issues: TeamIssue[], today: Day, days: number): { from: number; to: number } {
  const home = homeOf(today, days);
  let from = home - 56, to = home + days + 28;
  for (const { opened, due } of issues) {
    if (!due) continue;
    from = Math.min(from, numberOf(opened && opened < due ? opened : due) - 3);
    to = Math.max(to, numberOf(due) + 8);
  }
  return { from, to };
}
/** Uçların dışına çıkmayan konum. */
export const within = (at: number, days: number, { from, to }: { from: number; to: number }) => Math.max(from, Math.min(at, to - days));

/** “14 Ara 2026 – 3 Oca 2027”. Aynı yılda yıl bir kez yazar. */
export function fmtSpread(first: Day, last: Day) {
  return `${fmtShort(first)}${yearOf(first) === yearOf(last) ? '' : ` ${yearOf(first)}`} – ${fmtShort(last)} ${yearOf(last)}`;
}

// Başlık ve ızgara

export interface AxisCell {
  key: number; left: number; width: number;
  /** Üstte küçük, altta kalın yazı: “Çar” ve “23” ya da “Ocak 2027” ve “28–3”. */
  name: string; label: string;
  /** Üzerine gelince ve ekran okuyucuda yazan tam tarih. */
  full: string;
  weekend: boolean; today: boolean;
}
export interface Axis {
  /** Gün adları sığmıyorsa hücreler haftadır. */
  unit: 'day' | 'week';
  cells: AxisCell[];
  /** Gün çizgileri, hafta başı çizgileri ve hafta sonu zeminleri. */
  lines: number[]; weeks: number[]; weekends: { left: number; width: number }[];
  /** Bugünün ortası. Görünmüyorsa null. */
  now: number | null;
}
/** Gün adının ve numarasının okunabildiği en dar sütun. */
const DAY_CELL = 33;
export function axisOf(t: Track, today: Day): Axis {
  const step = t.width / t.days, unit = step >= DAY_CELL ? 'day' : 'week', first = Math.floor(t.at), end = t.at + t.days;
  const axis: Axis = { unit, cells: [], lines: [], weeks: [], weekends: [], now: null };
  for (let n = first; n < end; n++) {
    const day = dayOf(n), left = x(t, n), nth = weekday(day);
    if (day === today) axis.now = left + step / 2;
    if (nth === 5) axis.weekends.push({ left, width: Math.min(2, end - n) * step });
    else if (nth === 6 && n === first) axis.weekends.push({ left, width: step });
    if (n > t.at) (nth ? axis.lines : axis.weeks).push(left);
    if (unit === 'day') {
      const month = dateOf(day) === 1;
      axis.cells.push({
        key: n, left, width: step, name: dayShort(day), label: month ? fmtShort(day) : String(dateOf(day)),
        full: `${fmtDay(day)} ${yearOf(day)}`, weekend: nth > 4, today: day === today,
      });
    } else if (!nth || n === first) {
      const from = addDays(day, -nth), last = addDays(from, 6), starts = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(from, i)).find((d) => dateOf(d) === 1);
      const named = starts ?? (axis.cells.length ? null : last), month = named && MONTHS[monthOf(named) - 1]!, wide = step * 7 >= 104;
      axis.cells.push({
        key: n - nth, left: x(t, n - nth), width: step * 7, name: month ? `${wide ? month : month.slice(0, 3)} ${yearOf(named!)}` : '', label: `${dateOf(from)}–${dateOf(last)}`,
        full: `${fmtDay(from)} ${yearOf(from)} – ${fmtDay(last)} ${yearOf(last)}`, weekend: false, today: today >= from && today <= last,
      });
    }
  }
  // Hafta başlıklarında gün çizgisi yalnız kalabalık yapar.
  if (unit === 'week') axis.lines = [];
  return axis;
}

// Çubuk

/** Çubuğun yanına ya da içine yazılacakların genişliği. `brief` kalan sürenin tarihsiz hâlidir. */
export interface BarText { title: number; status: number; brief: number }
type Side = 'in' | 'left' | 'right';
export interface Bar {
  left: number; width: number;
  /** İş görünen aralıktan önce başlamış ya da sonra bitiyor. */
  before: boolean; after: boolean;
  /** Gecikmenin başladığı yer, çubuğun solundan. Gecikme yoksa null. */
  late: number | null;
  /** Gecikmenin başladığı gün görünüyor mu? */
  mark: boolean;
  title: Side; status: Side;
  /** Dar yerde önce tarih, sonra kalan süre gider: işin adı hep görünür. */
  told: 'full' | 'brief' | 'none';
}
/** İşin çubuğu bu aralıkta görünmüyor, adı o kenarda yazar. */
export interface Away { away: 'left' | 'right' }

/** Aynı gün açılıp biten iş de tutulabilsin. */
export const BAR_MIN = 14;
/** Adın tamamı sığmıyorsa: ilkinden dar çubuğa hiç yazılmaz, ikincisinden dar olanda yanda tamamına yer varsa oraya geçer. */
const TITLE_MIN = 150, TITLE_ROOM = 240;
export const STATUS_GAP = 9;

/** Görünmeyen çubuğu ekrana getiren konum: soldaysa sonunu, sağdaysa başını gösterir. */
export function towards({ opened, due }: TeamIssue, today: Day, days: number, away: Away['away']) {
  const last = numberOf(due! < today ? today : due!);
  return away === 'left' ? last - days + 4 : Math.min(opened ? numberOf(opened) : last, last) - 3;
}

/**
 * İşin çizelgedeki yeri. Çubuk açıldığı günün ortasından son günün ortasına, geciktiyse bugünün ortasına uzanır.
 * Açılış günü bilinmiyorsa başlangıç uydurulmaz, yalnız son gün ve varsa gecikme çizilir.
 */
export function barOf(issue: TeamIssue, today: Day, t: Track, text: BarText): Bar | Away | null {
  if (!issue.due || t.width <= 0) return null;
  const due = numberOf(issue.due) + 0.5, late = issue.due < today, end = late ? numberOf(today) + 0.5 : due;
  const start = issue.opened ? Math.min(numberOf(issue.opened) + 0.5, end) : due;
  const from = x(t, start), to = x(t, end);
  if (to <= 0 && from < 0) return { away: 'left' };
  if (from >= t.width) return { away: 'right' };
  let left = Math.max(0, from), width = Math.min(t.width, to) - left;
  if (width < BAR_MIN) {
    left = Math.max(0, Math.min(left + width / 2 - BAR_MIN / 2, t.width - BAR_MIN));
    width = BAR_MIN;
  }
  const before = from < 0, after = to > t.width, dueAt = x(t, due) - left, right = t.width - left - width - STATUS_GAP, space = left - STATUS_GAP;
  // Kısa çubuğa sığmayan ad, kalan süreyle birlikte yandaki boş yere yazılır.
  const least = Math.min(text.title, TITLE_MIN), all = text.title + text.status;
  const title: Side = width >= Math.min(text.title, TITLE_ROOM) ? 'in' : right >= all ? 'right' : space >= all ? 'left' : width >= least ? 'in' : right >= space ? 'right' : 'left';
  const rooms: [Side, number][] = title === 'in' ? [['right', right], ['in', width - least], ['left', space]] : [[title, (title === 'right' ? right : space) - least]];
  const roomFor = (need: number) => rooms.find(([, room]) => room >= need)?.[0];
  const whole = roomFor(text.status), part = whole ?? roomFor(text.brief);
  return {
    left, width, before, after, late: late ? Math.max(0, Math.min(dueAt, width)) : null, mark: late && dueAt > 0 && dueAt < width,
    title, status: part ?? title, told: whole ? 'full' : part ? 'brief' : 'none',
  };
}
