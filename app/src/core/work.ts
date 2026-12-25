// Çalışma günlüğünün hesapları. Süreler tam dakikadır. Boş süre “bilinmiyor” demektir, hiçbir yerde sıfır sayılmaz.
import { addDays, diffDays, SATURDAY, SUNDAY, weekday, type Day } from './dates.ts';
import { normalText } from './match.ts';
import { byPos, type State, type WorkDay, type WorkEntry } from './model.ts';
import { clean, fold } from './text.ts';

export const DAY_MINUTES = 1440;
/** Çalışma notuna sığan harf sayısı. */
export const WORK_NOTE_MAX = 500;
/** Aynı güne düşen iki satırın notu birleşince: ikisi de durur, aynısı bir kez yazılır. */
export const joinNotes = (...notes: string[]) => [...new Set(notes.map((n) => clean(n)).filter(Boolean))].join(' · ');

// Süre

/** “2 sa 30 dk”, eksiyse “−1 sa”. */
export function shortSpan(minutes: number): string {
  const n = Math.abs(minutes), h = Math.floor(n / 60), m = n % 60;
  return (minutes < 0 ? '−' : '') + [(h || !m) && `${h} sa`, m && `${m} dk`].filter(Boolean).join(' ');
}
/** “6 / 9 sa”. Dakikası olan süre kendi birimleriyle yazar: “6 sa 30 dk / 9 sa”. */
export const spanRatio = (part: number, whole: number) => (part % 60 || whole % 60 ? `${shortSpan(part)} / ${shortSpan(whole)}` : `${part / 60} / ${whole / 60} sa`);
export const signedSpan = (minutes: number) => (minutes > 0 ? '+' : '') + shortSpan(minutes);

/** Yazılan sürenin okunuşu. Boş bırakılan süre geçerlidir, bilinmiyor demektir. */
export type SpanReading = { minutes: number | null; problem: null } | { minutes: null; problem: string };
const read = (minutes: number | null): SpanReading => ({ minutes, problem: null });
const wrong = (problem: string): SpanReading => ({ minutes: null, problem });

/** Bir satıra yazılabilecek süre mi? Değilse nedeni. */
export function spanProblem(minutes: number | null): string | null {
  if (minutes === null) return null;
  if (!Number.isInteger(minutes)) return 'Süreyi tam dakika olarak yaz.';
  if (minutes < 0) return 'Süre eksi olamaz.';
  if (!minutes) return 'Sıfır yazılmaz. Bilmediğin süreyi boş bırak.';
  return minutes > DAY_MINUTES ? 'Bir güne 24 saatten uzun süre yazılamaz.' : null;
}
/** `zero` açıkken sıfır da geçerlidir: mola verilmedi demektir. */
const checked = (minutes: number, zero: boolean) => {
  const problem = zero && minutes === 0 ? null : spanProblem(minutes);
  return problem ? wrong(problem) : read(minutes);
};

const HOURS = '(?:saat|sa|h)', MINUTES = '(?:dakika|dk|m)';
const NAMED = new RegExp(`^(?:(\\d+) ?${HOURS})? ?(?:(\\d+) ?${MINUTES})?$`), HALF_NAMED = new RegExp(`^(\\d+) ?${HOURS} ?(\\d+)$`);
const DECIMAL = new RegExp(`^(\\d+)([.,])(\\d+)(?: ?${HOURS})?$`);

/** “2”, “2,5”, “1:25”, “45 dk” ve “3 sa 15 dk” okunur. Virgül ondalık saattir, iki nokta saat ile dakikayı ayırır. */
export function readSpan(typed: string, zero = false): SpanReading {
  const text = typed.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
  if (!text) return read(null);
  if (/^[-−–]/.test(text)) return wrong('Süre eksi olamaz.');
  const clocked = (h: number, m: number) => (m > 59 ? wrong('Dakika 0 ile 59 arasında olmalı.') : checked(h * 60 + m, zero));

  if (/^\d+$/.test(text)) return Number(text) > 24 ? wrong(`“${text}” saat sayılır. Dakikaysa “${text} dk” yaz.`) : checked(Number(text) * 60, zero);
  const colon = /^(\d+):(\d+)$/.exec(text);
  if (colon) return colon[2]!.length === 2 ? clocked(Number(colon[1]), Number(colon[2])) : wrong(`Dakikayı iki haneyle yaz, örneğin ${colon[1]}:05.`);
  const decimal = DECIMAL.exec(text);
  if (decimal) {
    const [, h, mark, part] = decimal as unknown as [string, string, string, string];
    // “2.30” kimine göre 2 saat 30 dakika, kimine göre 2,3 saattir. Tahmin edilmez.
    if (mark === '.' && part.length > 1) return wrong(`“${h}.${part}” iki türlü okunuyor. “${h}:${part}” ya da “${h},${part}” yaz.`);
    return checked(Math.round(Number(`${h}.${part}`) * 60), zero);
  }
  const [, h, m] = HALF_NAMED.exec(text) ?? NAMED.exec(text) ?? [];
  if (h !== undefined) return clocked(Number(h), Number(m ?? 0));
  return m !== undefined ? checked(Number(m), zero) : wrong('Süreyi 2, 2,5, 1:25, 45 dk ya da 3 sa 15 dk gibi yaz.');
}

/** Saat ve dakika ayrı yazılır. Saat alanına “2,5” ya da “1:25” yazan da anlaşılır. */
export function readFields(hours: string, minutes: string, zero = false): SpanReading {
  const h = hours.trim(), m = minutes.trim();
  if (!m && !/^\d*$/.test(h)) return readSpan(h, zero);
  if (/^[-−–]/.test(h) || /^[-−–]/.test(m)) return wrong('Süre eksi olamaz.');
  if (!h && !m) return read(null);
  if (!/^\d*$/.test(h)) return wrong('Saat alanına yalnız saati yaz.');
  if (!/^\d*$/.test(m) || Number(m) > 59) return wrong('Dakika 0 ile 59 arasında olmalı.');
  return checked(Number(h) * 60 + Number(m), zero);
}
/** Sürenin saat ve dakika alanlarındaki yazılışı. */
export const spanFields = (minutes: number | null) =>
  (minutes === null ? { hours: '', minutes: '' } : { hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60).padStart(2, '0') });
/** Mola da böyle yazılır, sıfır mola verilmedi demektir. Yalnız saat alanı doluysa “1 sa”, “1:30” ve “45 dk” da okunur. */
export const readRest = (hours: string, minutes: string): SpanReading => (minutes.trim() ? readFields(hours, minutes, true) : readSpan(hours, true));

// Mesai

/** Giriş ve çıkış saati elle yazılır: “08:30”, “8:30”, “8.30”, “830” ve “8” okunur. Boş bırakılan saat girilmemiş demektir. */
export function readClock(typed: string): SpanReading {
  const text = typed.trim(), m = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(text);
  if (!text) return read(null);
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return wrong('Saati 08:30 gibi yaz.');
  return read(Number(m[1]) * 60 + Number(m[2] ?? 0));
}
export const netOf = (h: Pick<WorkDay, 'start' | 'end' | 'rest'>) =>
  h.start === null || h.end === null || h.rest === null ? null : h.end - h.start - h.rest;

/** Yazılan saatler kaydedilebilir mi? Değilse nedeni. Yarım kalan giriş geçerlidir. */
export function hoursProblem({ start, end, rest }: Pick<WorkDay, 'start' | 'end' | 'rest'>): string | null {
  const minute = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0 && n < DAY_MINUTES);
  if (!minute(start) || !minute(end)) return 'Saati 08:30 gibi yaz.';
  if (!minute(rest)) return 'Molayı 1 sa ya da 1 sa 15 dk gibi yaz.';
  if (start === null || end === null) return null;
  if (end === start) return 'Giriş ile çıkış aynı saat olamaz.';
  if (end < start) return 'Çıkış girişten önce görünüyor. Mesai gece yarısını geçtiyse kalanını ertesi güne yaz.';
  if (rest === null) return 'Molayı da yaz. Mola vermediysen 0 yaz.';
  return rest > end - start ? 'Mola, giriş ile çıkış arasındaki süreden uzun.' : null;
}

/** Kaydı olmayan güne önerilen saatler ve mola. Yalnız ipucu ve hızlı seçimdir, kullanıcı kaydetmedikçe hiçbir hesaba girmez. */
export function usualOf(day: Day): { hint: [start: number, end: number]; quick: [start: number, end: number]; rest: number } {
  if (weekday(day) === SATURDAY) return { hint: [510, 810], quick: [510, 810], rest: 0 };
  return { hint: [360, 1020], quick: [510, 1110], rest: 60 };
}

// Gün

export interface DayWork {
  day: Day; hours: WorkDay | null;
  /** Ekrandaki sırasıyla. */
  entries: WorkEntry[];
  /** Süresi bilinen işlerin toplamı ve süresi yazılmamış işlerin sayısı. */
  known: number; unknown: number;
  /** Giriş, çıkış ve mola tamamsa net mesai. Yarım mesaide, izinde ve tatilde boştur. */
  net: number | null;
  /** Net mesaiden kayıtlı süre çıkınca kalan. Artıysa eksik kayıt, eksiyse fazla kayıt vardır. */
  left: number | null;
}
/** Aralıktaki satırlar, güne göre ve ekrandaki sırasıyla. Yılların kaydı her değişiklikte baştan sıralanmasın diye önce aralık seçilir. */
export const entriesByDay = (s: State, from: Day, to: Day): Map<Day, WorkEntry[]> =>
  Map.groupBy(Object.values(s.workEntries).filter((e) => e.day >= from && e.day <= to).sort((x, y) => byPos(x, y) || x.createdAt - y.createdAt), (e) => e.day);
export const sumOf = (entries: readonly WorkEntry[]) => entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0);
export const unknownIn = (entries: readonly WorkEntry[]) => entries.filter((e) => e.minutes === null).length;

function tally(day: Day, hours: WorkDay | null, entries: WorkEntry[]): DayWork {
  const known = sumOf(entries), net = hours?.kind === 'work' ? netOf(hours) : null;
  return { day, hours, entries, known, unknown: unknownIn(entries), net, left: net === null ? null : net - known };
}
export const dayWork = (s: State, day: Day, byDay = entriesByDay(s, day, day)): DayWork => tally(day, s.workDays[day] ?? null, byDay.get(day) ?? []);
/** Kaydedince gün nasıl görünecek? Görevin o gün satırı varsa eski süresi düşer, yenisi sayılır. */
export const withWork = (w: DayWork, there: WorkEntry | undefined, minutes: number | null): DayWork =>
  tally(w.day, w.hours, [...w.entries.filter((e) => e !== there), { minutes } as WorkEntry]);
/** Aralığın her günü, en yenisi önce. Kaydı olmayan gün de içindedir. */
export function worksBetween(s: State, from: Day, to: Day): DayWork[] {
  const out: DayWork[] = [], byDay = entriesByDay(s, from, to);
  for (let day = to; day >= from; day = addDays(day, -1)) out.push(dayWork(s, day, byDay));
  return out;
}
/** Günlükte bir izi olan günler, en yenisi önce: mesaisi, izni ya da en az bir işi yazılmış. */
export const recordedDays = (s: State): Day[] =>
  [...new Set([...Object.keys(s.workDays), ...Object.values(s.workEntries).map((e) => e.day)])].sort().reverse();

export type DayState = 'leave' | 'holiday' | 'none' | 'blank' | 'hours' | 'open' | 'short' | 'over' | 'unknown' | 'full';
/** Günün tek bakışta durumu. Netle toplam eşit olsa da süresiz iş varken gün tamam sayılmaz. */
export function dayStatus(w: DayWork): { state: DayState; text: string } {
  const { hours, net, left, unknown } = w;
  if (hours?.kind === 'leave') return { state: 'leave', text: 'İzinli' };
  if (hours?.kind === 'holiday') return { state: 'holiday', text: 'Tatil' };
  if (net === null || left === null) {
    if (hours && hours.start !== null) return { state: 'open', text: 'Çıkış girilmedi' };
    if (hours && hours.end !== null) return { state: 'open', text: 'Giriş girilmedi' };
    if (w.entries.length) return { state: 'hours', text: 'Mesai girilmedi' };
    if (hours) return { state: 'blank', text: 'Boş' };
    // Pazar varsayılan tatildir. Kayıt oluşmaz, çalışma ya da mesai yazılınca öbür günler gibi sayılır.
    return weekday(w.day) === SUNDAY ? { state: 'holiday', text: 'Tatil' } : { state: 'none', text: 'Kayıt yok' };
  }
  if (left > 0) return { state: 'short', text: `${shortSpan(left)} eksik` };
  if (left < 0) return { state: 'over', text: `${shortSpan(-left)} fazla` };
  return unknown ? { state: 'unknown', text: `${unknown} süresiz kayıt` } : { state: 'full', text: 'Tamam' };
}

/** Projenin bugünkü adı. Proje silindiyse satırın yazıldığı günkü adı. */
export const workProject = (s: State, e: Pick<WorkEntry, 'projectId' | 'projectName'>) => s.projects[e.projectId ?? '']?.name ?? e.projectName;
/** Aynı işin başka günlerdeki, GitLab işi seçilmemiş satırları: aynı görevin ya da aynı projede aynı adla yazılanlar. En yakın gün önce gelir. */
export function sameWorks(s: State, e: WorkEntry, most = 6): WorkEntry[] {
  const nameOf = (x: WorkEntry) => fold(normalText(x.title)), name = nameOf(e), far = (x: WorkEntry) => Math.abs(diffDays(x.day, e.day));
  const same = (x: WorkEntry) => (e.taskId && x.taskId ? x.taskId === e.taskId : nameOf(x) === name && (!x.projectId || !e.projectId || x.projectId === e.projectId));
  return Object.values(s.workEntries).filter((x) => x.day !== e.day && !x.link && same(x)).sort((x, y) => far(x) - far(y) || y.day.localeCompare(x.day) || byPos(x, y)).slice(0, most);
}
/** Görevin o gündeki satırı. */
export const workOf = (s: State, taskId: string, day: Day) => Object.values(s.workEntries).find((e) => e.taskId === taskId && e.day === day);

// GitLab işareti

export type Mark = 'open' | 'done' | 'changed';
type Marked = Pick<WorkEntry, 'minutes' | 'markedAt' | 'markedMinutes'> & Partial<Pick<WorkEntry, 'source'>>;
/** Süre işaretlendiği andakine dönerse işaret yeniden geçerlidir. */
export const markOf = (e: Marked): Mark => (e.markedAt === null ? 'open' : e.markedMinutes === e.minutes ? 'done' : 'changed');

/** İşaretlendikten sonra süresi değişen satırın uyarısı. Bilinmeyen süreyle fark hesaplanmaz. */
export function markNote(e: Marked): string | null {
  if (markOf(e) !== 'changed') return null;
  const { minutes, markedMinutes: was } = e;
  return [
    was === null ? 'Süresizken işaretledin' : e.source?.minutes === was ? `GitLab’da ${shortSpan(was)}` : `${shortSpan(was)} olarak işaretledin`, minutes === null ? 'Şimdi süresi yok' : `Şimdi ${shortSpan(minutes)}`,
    was === null || minutes === null ? 'Süre değişti' : signedSpan(minutes - was), 'GitLab’ı kontrol et',
  ].join(' · ');
}

export interface Waiting {
  /** Hiç işaretlenmemiş kayıtlar, bilinen süreleri ve içlerinde süresi olmayanların sayısı. */
  count: number; known: number; unknown: number;
  /** İşaretlendikten sonra süresi değişenler. Bir kısmı zaten girildiği için süreleri toplama katılmaz. */
  changed: number;
}
export function waitingOf(entries: readonly WorkEntry[]): Waiting {
  const open = entries.filter((e) => markOf(e) === 'open');
  return { count: open.length, known: sumOf(open), unknown: unknownIn(open), changed: entries.filter((e) => markOf(e) === 'changed').length };
}
