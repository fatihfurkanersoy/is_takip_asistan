import { dayAt, diffDays } from './dates.ts';
import { allSteps, type Activity, type Id, type State } from './model.ts';
import { nextStep, progress } from './plan.ts';

export type StatusSource = 'note' | 'memo' | 'done' | 'steps' | Activity['kind'] | 'none';
export interface ProjectStatus {
  text: string; at: number | null; source: StatusSource;
  progress: string | null; taskId: Id | null;
  /** Uzun süredir dokunulmadı. */
  stale: boolean;
  /** Kullanıcının cümlesinden daha yeni, dışarıdan okunan bilgi. Cümlenin yerine geçmez. */
  aside: Activity | null;
}
const STALE_DAYS = 10;

/** “Kaldığın yer”: kullanıcının en yeni izi. Elle not gerekmez, adım işaretlemek de iz bırakır. */
export function projectStatus(s: State, projectId: Id, now: number): ProjectStatus {
  type Trace = Pick<ProjectStatus, 'text' | 'source'> & { at: number; progress?: string; taskId?: Id };
  const traces: Trace[] = [];
  const note = s.projects[projectId]?.note;
  if (note) traces.push({ ...note, source: 'note' });
  for (const t of Object.values(s.tasks)) {
    if (t.projectId !== projectId) continue;
    if (t.memo) traces.push({ ...t.memo, source: 'memo', taskId: t.id });
    if (t.doneAt) traces.push({ text: `Bitti → ${t.title}`, at: t.doneAt, source: 'done', taskId: t.id });
    else {
      const at = Math.max(0, ...allSteps(t).map((x) => x.doneAt ?? 0));
      if (!at) continue;
      const next = nextStep(t), p = progress(t);
      traces.push({
        text: next ? `Sonraki adım → ${next.title}` : `Adımlar bitti → ${t.title}`,
        at, source: 'steps', progress: `${p.done}/${p.total}`, taskId: t.id,
      });
    }
  }
  // Aynı anda düşen izlerde kullanıcının yazdığı cümle önce gelir (dizideki sıra korunur).
  const main = traces.sort((a, b) => b.at - a.at)[0];
  const latest = Object.values(s.activities).filter((a) => a.projectId === projectId && a.kind !== 'day').sort((a, b) => b.at - a.at)[0];
  const old = (at: number) => diffDays(dayAt(at), dayAt(now)) >= STALE_DAYS;

  if (!main) {
    return latest
      ? { text: latest.text, at: latest.at, source: latest.kind, progress: null, taskId: null, stale: old(latest.at), aside: null }
      : { text: '', at: null, source: 'none', progress: null, taskId: null, stale: false, aside: null };
  }
  const aside = latest && latest.at > main.at ? latest : null;
  return {
    text: main.text, at: main.at, source: main.source, progress: main.progress ?? null, taskId: main.taskId ?? null,
    stale: old(Math.max(main.at, aside?.at ?? 0)), aside,
  };
}
