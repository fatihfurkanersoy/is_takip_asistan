// Görev ve toplantı satırındaki süre formu: açılışı, gün değişimi ve yazacağı kayıt.
import type { Occurrence } from '../../core/calendar.ts';
import type { Day } from '../../core/dates.ts';
import type { Id, WorkEntry } from '../../core/model.ts';
import { workOf } from '../../core/work.ts';
import { a, type Logging } from './app.svelte.ts';

/** Kaydın üzerine yazılacak satır: görevin o günkü, toplantının o tekrardaki kaydı. */
export const recordOf = ({ id, from, day }: Pick<Logging, 'id' | 'from' | 'day'>): WorkEntry | undefined =>
  from ? Object.values(a.state.workEntries).find((e) => e.meetingId === id && e.meetingDay === from) : workOf(a.state, id, day);

const EMPTY = { hours: '', minutes: '' };
const fields = (minutes: number | null) =>
  (minutes === null ? EMPTY : { hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60).padStart(2, '0') });

let opener: HTMLElement | null = null;
/** Formu kapatır ve odağı onu açan düğmeye geri verir. */
export function closeLogging() {
  a.logging = null;
  const from = opener;
  opener = null;
  // Düğme formla birlikte satıra geri gelir.
  requestAnimationFrame(() => { if (from?.isConnected && document.activeElement === document.body) from.focus({ preventScroll: true }); });
}
/** Aynı düğme formu kapatır. Öbür düğme, yazılanı silmeden türünü değiştirir. */
export function logTask(id: Id, finish: boolean) {
  const open = a.logging;
  if (open?.id === id && !open.from) {
    if (open.finish === finish) closeLogging();
    else open.finish = finish;
    return;
  }
  opener = document.activeElement as HTMLElement | null;
  a.logging = { id, from: null, finish, day: a.today, ...fields(workOf(a.state, id, a.today)?.minutes ?? null) };
}
/** Toplantının planlanan süresi hazır gelir ve düzeltilebilir. Daha önce yazıldıysa o kayıt açılır. */
export function logMeeting(m: Pick<Occurrence, 'id' | 'day' | 'duration'>) {
  if (a.logging?.id === m.id && a.logging.from === m.day) return closeLogging();
  const there = recordOf({ id: m.id, from: m.day, day: m.day });
  opener = document.activeElement as HTMLElement | null;
  a.logging = { id: m.id, from: m.day, finish: false, day: there?.day ?? m.day, ...fields(there ? there.minutes : m.duration) };
}
/** Kaydı olan güne geçince onun süresi gelir. Yeni yazılan süre yalnız kaydı olmayan günler arasında taşınır. */
export function changeDay(log: Logging, day: Day, typed: Pick<Logging, 'hours' | 'minutes'>): Pick<Logging, 'hours' | 'minutes'> {
  if (log.from) {
    log.day = day;
    return typed;
  }
  const kept = recordOf(log) ? typed : { hours: log.hours, minutes: log.minutes }, there = recordOf({ ...log, day });
  Object.assign(log, { day }, there ? fields(there.minutes) : kept);
  return kept;
}
