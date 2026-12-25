// Gün "2026-12-21" biçiminde yerel takvim günüdür, saat gece yarısından beri geçen dakikadır.
// Böylece kayıtlar saat dilimi ya da yaz saati değişse de kaymaz.
export type Day = string;

const DAY_MS = 86_400_000;
export const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'] as const;
export const DAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;
export const MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
] as const;

const two = (n: number) => String(n).padStart(2, '0');
const utc = (day: Day) => Date.parse(day + 'T00:00:00Z');
const fromUtc = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = utc(value);
  return !Number.isNaN(ms) && fromUtc(ms) === value;
}

export const makeDay = (year: number, month: number, date: number): Day => `${String(year).padStart(4, '0')}-${two(month)}-${two(date)}`;
export const yearOf = (day: Day) => Number(day.slice(0, 4));
export const monthOf = (day: Day) => Number(day.slice(5, 7));
export const dateOf = (day: Day) => Number(day.slice(8, 10));

export const addDays = (day: Day, n: number): Day => fromUtc(utc(day) + n * DAY_MS);
export const diffDays = (from: Day, to: Day) => Math.round((utc(to) - utc(from)) / DAY_MS);
/** Pazartesi sıfırdır. */
export const weekday = (day: Day) => (new Date(utc(day)).getUTCDay() + 6) % 7;
export const SATURDAY = 5, SUNDAY = 6;
export const weekOf = (day: Day): Day => addDays(day, -weekday(day));
export const weekDays = (day: Day): Day[] => DAYS.map((_, i) => addDays(weekOf(day), i));
export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
/** Günün ayının ilk ve son günü. `ahead` o kadar ay sonrasını verir, aralıktan sonra yıl da ilerler. */
export function monthDays(day: Day, ahead = 0): [first: Day, last: Day] {
  const index = yearOf(day) * 12 + monthOf(day) - 1 + ahead, year = Math.floor(index / 12), month = (index % 12) + 1;
  return [makeDay(year, month, 1), makeDay(year, month, daysInMonth(year, month))];
}

/** Yerel gün ve dakikanın gerçek zamandaki karşılığı. */
export const instant = (day: Day, minutes = 0) =>
  new Date(yearOf(day), monthOf(day) - 1, dateOf(day), Math.floor(minutes / 60), minutes % 60).getTime();
export function dayAt(ms: number): Day {
  const d = new Date(ms);
  return makeDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
export function minutesAt(ms: number) {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

export const clock = (minutes: number) => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
export function fmtSpan(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h && `${h} saat`, (m || !h) && `${m} dk`].filter(Boolean).join(' ');
}
/** GitLab’a girilen süre, saniyeden: “2 saat / 8 saat”. */
export function fmtSpent(spent: number, estimate: number) {
  const span = (seconds: number) => fmtSpan(Math.round(seconds / 60));
  return estimate ? `${span(spent)} / ${span(estimate)}` : span(spent);
}
export function parseClock(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

export const monthName = (day: Day) => MONTHS[monthOf(day) - 1]!;
export const dayName = (day: Day) => DAYS[weekday(day)]!;
export const dayShort = (day: Day) => DAYS_SHORT[weekday(day)]!;
export const fmtDay = (day: Day) => `${dateOf(day)} ${monthName(day)}`;
/** “24.12.2026”. Günlüğün başlıklarında ve Obsidian metninde. */
export const fmtDotted = (day: Day) => day.split('-').reverse().join('.');
export const fmtShort = (day: Day) => `${dateOf(day)} ${monthName(day).slice(0, 3)}`;
/** Günü bir yıla yakın ya da daha uzaksa yılıyla yazar: “20 Şubat 2025”. */
export const fmtFar = (day: Day, today: Day) => (Math.abs(diffDays(day, today)) > 300 ? `${fmtDay(day)} ${yearOf(day)}` : fmtDay(day));
/** Dar yerler için: “26 Ara”, bir yıla yakın ya da daha uzaksa “26 Ara 2025”. */
export const fmtNear = (day: Day, today: Day) => (Math.abs(diffDays(day, today)) > 300 ? `${fmtShort(day)} ${yearOf(day)}` : fmtShort(day));
export function fmtRange(day: Day) {
  const first = weekOf(day), last = addDays(first, 6);
  return `${monthOf(first) === monthOf(last) ? dateOf(first) : fmtDay(first)} – ${fmtDay(last)}`;
}
export function weekName(day: Day, today: Day) {
  const gap = diffDays(weekOf(today), weekOf(day));
  return gap === 0 ? 'Bu hafta' : gap === 7 ? 'Gelecek hafta' : gap === -7 ? 'Geçen hafta' : 'Hafta planı';
}

export function ago(at: number, now: number) {
  if (now - at < 5 * 60_000) return 'Az önce';
  const days = diffDays(dayAt(at), dayAt(now));
  const time = clock(minutesAt(at)).replace(':', '.');
  if (days <= 0) return `Bugün, ${time}`;
  if (days === 1) return `Dün, ${time}`;
  return days < 31 ? `${days} gün önce` : fmtFar(dayAt(at), dayAt(now));
}
/** En kısa hâli: bugünse saati, dünse “Dün”, daha eskiyse günü. */
export function briefly(at: number, now: number) {
  const day = dayAt(at), today = dayAt(now), days = diffDays(day, today);
  return days <= 0 ? clock(minutesAt(at)) : days === 1 ? 'Dün' : fmtNear(day, today);
}
export function waitingSince(at: number, now: number) {
  const days = diffDays(dayAt(at), dayAt(now));
  return days <= 0 ? 'Bugünden beri' : days === 1 ? 'Dünden beri' : `${days} gündür`;
}
