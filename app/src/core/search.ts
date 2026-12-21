import { addDays, diffDays, type Day } from './dates.ts';
import { occursOn } from './calendar.ts';
import { activeProjects, allSteps, type Id, type Meeting, type State } from './model.ts';
import { clean, fold } from './text.ts';

export type HitKind = 'project' | 'task' | 'wait' | 'meeting' | 'message';
export interface Hit { kind: HitKind; id: Id; title: string; projectId: Id | null; day: Day | null; done: boolean }
const ORDER: HitKind[] = ['project', 'task', 'wait', 'meeting', 'message'];

function rate(words: string[], title: string, rest: string) {
  let total = 0;
  for (const w of words) {
    const at = title.indexOf(w);
    if (at === 0) total += 100;
    else if (at > 0) total += title[at - 1] === ' ' ? 60 : 30;
    else if (rest.includes(w)) total += 10;
    else return 0;
  }
  return total;
}
function shownDay(m: Meeting, today: Day): Day {
  if (!m.repeat || m.day >= today) return m.day;
  for (let i = 0; i < 62; i++) if (occursOn(m, addDays(today, i))) return addDays(today, i);
  return m.day;
}

/** `hide`, kullanıcının Ayarlar’dan kapattığı bölümlerdir. */
export function search(s: State, query: string, today: Day, { limit = 8, hide = [] }: { limit?: number; hide?: HitKind[] } = {}): Hit[] {
  const words = fold(clean(query)).split(' ').filter(Boolean);
  if (!words.length) {
    return activeProjects(s).slice(0, limit).map((p) => ({ kind: 'project', id: p.id, title: p.name, projectId: p.id, day: null, done: false }));
  }
  const hits: (Hit & { score: number })[] = [];
  const add = (hit: Hit, extra: string[], penalty = 0) => {
    if (hide.includes(hit.kind)) return;
    const project = s.projects[hit.projectId ?? '']?.name ?? '';
    const score = rate(words, fold(hit.title), fold([...extra, project].join(' ')));
    if (score) hits.push({ ...hit, score: score - penalty });
  };
  for (const p of Object.values(s.projects)) {
    add({ kind: 'project', id: p.id, title: p.name, projectId: p.id, day: null, done: !!p.archivedAt }, [p.note?.text ?? ''], p.archivedAt ? 40 : 0);
  }
  for (const t of Object.values(s.tasks)) {
    const more = [t.memo?.text ?? '', ...t.steps.map((g) => g.title), ...allSteps(t).map((x) => x.title), t.link ? `#${t.link.iid}` : ''];
    add({ kind: 'task', id: t.id, title: t.title, projectId: t.projectId, day: t.day, done: !!t.doneAt }, more, t.doneAt ? 45 : 0);
  }
  for (const w of Object.values(s.waits)) {
    add({ kind: 'wait', id: w.id, title: w.title, projectId: w.projectId, day: null, done: !!w.doneAt }, [], w.doneAt ? 45 : 0);
  }
  for (const m of Object.values(s.meetings)) {
    const day = shownDay(m, today);
    add({ kind: 'meeting', id: m.id, title: m.title, projectId: m.projectId, day, done: false }, [], day < today ? Math.min(40, 10 + diffDays(day, today)) : 0);
  }
  for (const m of Object.values(s.messages)) {
    add({ kind: 'message', id: m.id, title: m.text, projectId: m.projectId, day: m.day, done: false }, [m.author], 80);
  }
  return hits
    .sort((a, b) => b.score - a.score || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.title.localeCompare(b.title, 'tr'))
    .slice(0, limit)
    .map(({ score: _, ...hit }) => hit);
}
