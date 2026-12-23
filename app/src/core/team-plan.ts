// Ekip planının çizim kuralları: hangi günler görünür, çubuk nerede başlar, yazısı nereye sığar.
// Ölçüler verilen genişliğe göre pikseldir. Ekranı bilmez, başka bir zaman çizelgesi de aynı işlevleri kullanabilir.
import { addDays, dateOf, dayShort, daysInMonth, diffDays, fmtDay, fmtShort, MONTHS, monthOf, weekday, weekOf, yearOf, type Day } from './dates.ts';
import type { TeamIssue } from './team.ts';

/** Hazır ölçekler, gün olarak. “3 ay” tam haftalarla on üç haftadır. */
export const SCALES = [[7, '1 hafta'], [14, '2 hafta'], [21, '3 hafta'], [28, '4 hafta'], [56, '8 hafta'], [91, '3 ay']] as const;
export const START_SCALE = 21;
/** Fareyle yakınlaştırmanın uçları: bir hafta ile yarım yıl. Arada her gün sayısı olabilir. */
export const DAYS_MIN = 7, DAYS_MAX = 182;
/** “3 hafta”. Hazır olmayan ölçekte “17 gün” ya da “5 hafta”. */
export const scaleName = (days: number) => SCALES.find(([d]) => d === days)?.[1] ?? (days % 7 ? `${days} gün` : `${days / 7} hafta`);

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
/** Ölçek değişince sol kenardaki gün. Alanın `part` oranında duran gün yerinden oynamaz. */
export const pinned = (at: number, days: number, next: number, part: number) => at + (days - next) * part;
/** Uçların dışına çıkmayan konum. */
export const within = (at: number, days: number, { from, to }: { from: number; to: number }) => Math.max(from, Math.min(at, to - days));

/** “14 Ara 2026 – 3 Oca 2027”. Aynı yılda yıl bir kez yazar. */
export function fmtSpread(first: Day, last: Day) {
  return `${fmtShort(first)}${yearOf(first) === yearOf(last) ? '' : ` ${yearOf(first)}`} – ${fmtShort(last)} ${yearOf(last)}`;
}

// Başlık ve ızgara

export interface AxisCell {
  key: number; left: number; width: number;
  /** Günde üstte “Çar”, altta “23”. Ayın biri “1 Oca” yazar, dar günde ay üsttedir. Haftada ve ayda yalnız `label`: “21 Ara” ya da “Aralık 2026”. */
  name: string; label: string;
  /** Üzerine gelince ve ekran okuyucuda yazan tam tarih. */
  full: string;
  weekend: boolean; today: boolean;
}
export interface Axis {
  /** Günler sığmıyorsa hücreler haftadır, haftalar da sığmıyorsa ay. */
  unit: 'day' | 'week' | 'month';
  /** Günler dar: “1 Oca” ve “Bugün” yan yana sığmaz. */
  tight: boolean;
  cells: AxisCell[];
  /** İnce çizgiler, hafta başındaki (ayda ay başındaki) belirgin çizgiler ve hafta sonu zeminleri. */
  lines: number[]; weeks: number[]; weekends: { left: number; width: number }[];
  /** Bugünün ortası. Görünmüyorsa null. */
  now: number | null;
}
/** “Bugün” yazısının, gün adının, “21 Ara” yazısının ve gün çizgilerinin sığdığı en dar aralık. */
const WIDE_DAY = 42, DAY_CELL = 25, WEEK_CELL = 52, DAY_LINE = 15;
export function axisOf(t: Track, today: Day): Axis {
  const step = t.width / t.days, unit = step >= DAY_CELL ? 'day' : step * 7 >= WEEK_CELL ? 'week' : 'month', first = Math.floor(t.at), end = t.at + t.days;
  const axis: Axis = { unit, tight: unit === 'day' && step < WIDE_DAY, cells: [], lines: [], weeks: [], weekends: [], now: null };
  /** Kenarda yarım kalan haftanın ve ayın adı görünen kısmına yazılır, oraya da sığmıyorsa yazılmaz. */
  const stretch = (from: Day, days: number, label: (room: number) => string) => {
    const last = addDays(from, days - 1), left = Math.max(0, x(t, numberOf(from))), width = Math.min(t.width, x(t, numberOf(from) + days)) - left;
    axis.cells.push({
      key: numberOf(from), left, width, name: '', label: label(width), full: `${fmtDay(from)} ${yearOf(from)} – ${fmtDay(last)} ${yearOf(last)}`,
      weekend: false, today: today >= from && today <= last,
    });
  };
  for (let n = first; n < end; n++) {
    const day = dayOf(n), left = x(t, n), nth = weekday(day), date = dateOf(day), opens = unit === 'month' ? date === 1 : !nth;
    if (day === today) axis.now = left + step / 2;
    if (unit !== 'month' && (nth === 5 || (nth === 6 && n === first))) axis.weekends.push({ left, width: Math.min(7 - nth, end - n) * step });
    if (n > t.at && opens) axis.weeks.push(left);
    else if (n > t.at && (unit === 'month' ? !nth : step >= DAY_LINE)) axis.lines.push(left);
    if (unit === 'day') {
      const opening = date === 1 ? fmtShort(day) : '';
      axis.cells.push({
        key: n, left, width: step, name: opening && axis.tight ? opening.slice(2) : dayShort(day), label: opening && !axis.tight ? opening : String(date),
        full: `${fmtDay(day)} ${yearOf(day)}`, weekend: nth > 4, today: day === today,
      });
    } else if (opens || n === first) {
      const from = addDays(day, unit === 'week' ? -nth : 1 - date), month = MONTHS[monthOf(from) - 1]!, short = month.slice(0, 3);
      if (unit === 'week') stretch(from, 7, (room) => (room < WEEK_CELL - 4 ? '' : fmtShort(from)));
      else stretch(from, daysInMonth(yearOf(from), monthOf(from)), (room) => (room < 32 ? '' : room < 66 ? short : `${room < 100 ? short : month} ${yearOf(from)}`));
    }
  }
  return axis;
}

// Çubuk

/** Yazıların genişliği, aralarındaki boşluklarla birlikte. */
export interface BarText {
  /** Çubuğun içinde numara ve ad dışında kalan yer: iki kenar ve yalnız etiketlenenin `@` işareti. */
  edge: number;
  badge: number; name: number;
  /** Adı sığmayan işin S3 etiketi. Yoksa sıfır. */
  tag: number;
  /** Son tarih ile kalan süre. `brief` tarihsiz hâlidir. */
  status: number; brief: number;
}
export interface Bar {
  left: number; width: number;
  /** İş görünen aralıktan önce başlamış ya da sonra bitiyor. */
  before: boolean; after: boolean;
  /** Gecikmenin başladığı yer, çubuğun solundan. Gecikme yoksa null. */
  late: number | null;
  /** Gecikmenin başladığı gün görünüyor mu? */
  mark: boolean;
  /** Ad çubuğun dışına hiç yazılmaz: tamamı sığar, sonu kesilir ya da görünmez. Dar çubukta önce numara gider. */
  badge: boolean; name: 'full' | 'cut' | 'none';
  /** Kalan sürenin yeri. Dar yerde önce tarih, sonra kalan süre gider. */
  status: 'right' | 'in' | 'left'; told: 'full' | 'brief' | 'none';
  /** Adı sığmayan işin S3 etiketi de aynı yanda yazar. */
  tag: boolean;
}
/** İşin çubuğu bu aralıkta görünmüyor, numarası o kenarda yazar. */
export interface Away { away: 'left' | 'right' }

/** Uzun ölçekte bir günlük iş de tutulabilsin. */
export const BAR_MIN = 12;
/** Ad bundan dar yere yazılmaz. Kesilen adın yanında numara, ada en az `NAME_ROOM` kalıyorsa durur. */
const NAME_MIN = 32, NAME_ROOM = 64;
/** Çubuk ile yanındaki yazının arası; sağda süren işin içindeki yazıya eklenen ok. */
export const STATUS_GAP = 7, ARROW = 15;
/** Numara ile adın verilen yere sığan hâli. Tamamı ancak numarasız sığan ad kesilmez, numara gider. */
function inside(room: number, { badge, name }: BarText): Pick<Bar, 'badge' | 'name'> {
  if (name <= room) return { badge: badge + name <= room, name: 'full' };
  if (room >= NAME_MIN) return { badge: badge + NAME_ROOM <= room, name: 'cut' };
  return { badge: badge <= room, name: 'none' };
}

/** Görünmeyen çubuğu ekrana getiren konum: soldaysa sonunu, sağdaysa başını gösterir. */
export function towards({ opened, due }: TeamIssue, today: Day, days: number, away: Away['away']) {
  const last = numberOf(due! < today ? today : due!);
  return away === 'left' ? last - days + 4 : Math.min(opened ? numberOf(opened) : last, last) - 3;
}

/**
 * İşin çizelgedeki yeri. Çubuk açıldığı günün başından son günün sonuna, geciktiyse bugünün sonuna uzanır.
 * Açılış günü bilinmiyorsa başlangıç uydurulmaz, yalnız son gün ve varsa gecikme çizilir.
 */
export function barOf(issue: TeamIssue, today: Day, t: Track, text: BarText): Bar | Away | null {
  if (!issue.due || t.width <= 0) return null;
  const due = numberOf(issue.due) + 1, late = issue.due < today, end = late ? numberOf(today) + 1 : due;
  const from = x(t, issue.opened ? Math.min(numberOf(issue.opened), end - 1) : due - 1), to = x(t, end);
  if (to <= 0) return { away: 'left' };
  if (from >= t.width) return { away: 'right' };
  let left = Math.max(0, from), width = Math.min(t.width, to) - left;
  if (width < BAR_MIN) {
    left = Math.max(0, Math.min(left + width / 2 - BAR_MIN / 2, t.width - BAR_MIN));
    width = BAR_MIN;
  }
  const before = from < 0, after = to > t.width, dueAt = x(t, due) - left;
  const shape = { left, width, before, after, late: late ? Math.max(0, Math.min(dueAt, width)) : null, mark: late && dueAt > 0 && dueAt < width };

  const room = width - text.edge, arrow = after ? ARROW : 0, plain = inside(room, text), whole = plain.name === 'full';
  // Kalan süre önce sağda yer arar. Tamamı görünen adı kestirmeyecekse içeriye girer, ad zaten kesikse önce sola bakılır.
  const kept = whole ? (plain.badge ? text.badge : 0) + text.name : text.badge + NAME_ROOM;
  const space = { right: t.width - left - width - STATUS_GAP, in: room - arrow - kept, left: left - STATUS_GAP };
  const order = whole ? (['right', 'in', 'left'] as const) : (['right', 'left', 'in'] as const);
  for (const tag of !whole && text.tag ? [text.tag, 0] : [0]) for (const [told, size] of [['full', text.status], ['brief', text.brief]] as const) {
    const status = order.find((side) => size + tag <= space[side] && !(tag && side === 'in'));
    if (status) return { ...shape, ...(status === 'in' ? inside(room - arrow - size, text) : plain), status, told, tag: tag > 0 };
  }
  return { ...shape, ...plain, status: 'right', told: 'none', tag: false };
}
