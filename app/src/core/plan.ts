import { addDays, dayAt, diffDays, instant, weekOf, type Day } from './dates.ts';
import { allSteps, byPos, type Id, type State, type Suggestion, type Task } from './model.ts';

/** Haftada görünen iş. `carried` kaç haftadır devrettiğini söyler; kayıt değişmez, yalnız görünüm taşınır. */
export type PlannedTask = Task & { carried: number };
export interface PlanView { open: PlannedTask[]; day: PlannedTask[]; pool: PlannedTask[]; done: PlannedTask[] }

export function planned(t: Task, today: Day): PlannedTask {
  const now = weekOf(today);
  return !t.doneAt && t.week && t.week < now
    ? { ...t, week: now, day: null, carried: diffDays(t.week, now) / 7 }
    : { ...t, carried: 0 };
}

/** Rafa kaldırılan projenin kayıtları durur, planda görünmez. */
export const shelved = (s: State, projectId: Id | null) => !!s.projects[projectId ?? '']?.archivedAt;

export function planView(s: State, day: Day, today: Day): PlanView {
  const week = weekOf(day);
  const rows = Object.values(s.tasks).filter((t) => !shelved(s, t.projectId)).map((t) => planned(t, today))
    .filter((t) => t.week === week).sort(byPos);
  const open = rows.filter((t) => !t.doneAt);
  return {
    open,
    day: open.filter((t) => t.day === day),
    pool: open.filter((t) => t.day !== day),
    done: rows.filter((t) => t.doneAt).sort((a, b) => b.doneAt! - a.doneAt!),
  };
}

export function progress(t: Pick<Task, 'steps'>) {
  const all = allSteps(t);
  return { done: all.filter((x) => x.doneAt).length, total: all.length };
}
export const nextStep = (t: Pick<Task, 'steps'>) => allSteps(t).find((x) => !x.doneAt);

export const openWaits = (s: State) =>
  Object.values(s.waits).filter((w) => !w.doneAt && !shelved(s, w.projectId)).sort((a, b) => a.since - b.since);
/** Bu hafta yanıtı gelenler, hafta sonuna kadar altta görünür. */
export const answeredWaits = (s: State, today: Day) =>
  Object.values(s.waits).filter((w) => w.doneAt && w.doneAt >= instant(weekOf(today)) && !shelved(s, w.projectId));
export function focused(s: State): Task | undefined {
  const t = s.tasks[s.app.app!.focus ?? ''];
  return t && !t.doneAt ? t : undefined;
}

/** Bu kadar gündür dokunulmayan iş eskidir. Son günü yaklaşan ya da yeni geçen yine de güncel sayılır. */
const RECENT = 30, SOON = 14, LATE = 7;
/** Önerinin dayandığı bilginin zamanı: işin GitLab’daki son değişikliği ya da yapay zekânın onu bulduğu an. */
export const offeredAt = (x: Suggestion) => (x.link ? (x.link.at ?? 0) : x.createdAt);
/** Onay bekleyen iş önerileri, en son değişen önce. Eskiler ayrılır, kendiliğinden gösterilmez. */
export function offers(s: State, today: Day): { fresh: Suggestion[]; old: Suggestion[] } {
  const isFresh = (x: Suggestion) =>
    dayAt(offeredAt(x)) >= addDays(today, -RECENT) || (!!x.due && x.due >= addDays(today, -LATE) && x.due <= addDays(today, SOON));
  // Aynı gün değişenlerde yeni açılan önce gelir. Toplu bir düzenleme eski işleri öne çıkarmasın.
  const all = Object.values(s.suggestions).filter((x) => x.kind === 'task' && x.state === 'open' && !shelved(s, x.projectId))
    .sort((a, b) => dayAt(offeredAt(b)).localeCompare(dayAt(offeredAt(a))) || b.createdAt - a.createdAt);
  return { fresh: all.filter(isFresh), old: all.filter((x) => !isFresh(x)) };
}

/** Teslimi verilen günler arasında olan açık işler. */
export const dueBetween = (s: State, from: Day, to: Day) =>
  Object.values(s.tasks).filter((t) => !t.doneAt && t.due && t.due >= from && t.due <= to && !shelved(s, t.projectId))
    .sort((a, b) => a.due!.localeCompare(b.due!) || a.pos - b.pos);

/** Projede sıradaki iş: önce bu haftanın planı, sonra planlanmamışlar. */
export function nextTask(s: State, projectId: Id, today: Day): PlannedTask | undefined {
  const open = Object.values(s.tasks).filter((t) => t.projectId === projectId && !t.doneAt).map((t) => planned(t, today));
  const rank = (t: PlannedTask) => (t.day === today ? 0 : t.week === weekOf(today) ? 1 : t.week ? 2 : 3);
  return open.sort((a, b) => rank(a) - rank(b) || a.pos - b.pos)[0];
}
