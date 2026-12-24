import { addDays, diffDays, type Day } from './dates.ts';
import { occursOn } from './calendar.ts';
import { activeProjects, allSteps, type Id, type Meeting, type State } from './model.ts';
import { noteName } from './notes.ts';
import { messageName } from './rocket.ts';
import { clean, fold } from './text.ts';

export type HitKind = 'project' | 'task' | 'wait' | 'meeting' | 'note' | 'message';
export interface Hit { kind: HitKind; id: Id; title: string; projectId: Id | null; day: Day | null; done: boolean }
const ORDER: HitKind[] = ['project', 'task', 'wait', 'meeting', 'note', 'message'];

interface Prepared { title: string; rest: string }
/** Kayıt satırı değişmez, yerine yenisi yazılır. Bu yüzden aranacak metin satır başına bir kez hazırlanır. */
const prepared = new WeakMap<object, Prepared>();
function prepare(row: object, title: string, more: () => string[]): Prepared {
  let hit = prepared.get(row);
  if (!hit) prepared.set(row, (hit = { title: fold(title), rest: fold(more().join(' ')) }));
  return hit;
}
function rate(words: string[], { title, rest }: Prepared, project: string) {
  let total = 0;
  for (const w of words) {
    const at = title.indexOf(w);
    if (at === 0) total += 100;
    else if (at > 0) total += title[at - 1] === ' ' ? 60 : 30;
    else if (rest.includes(w) || project.includes(w)) total += 10;
    else return 0;
  }
  return total;
}
/** Tekrarlanan toplantının bugünden sonraki ilk günü. Serinin kendi ilk günü silinmiş olabilir. */
function shownDay(m: Meeting, today: Day): Day {
  const from = m.day > today ? m.day : today;
  if (m.repeat) for (let i = 0; i < 62; i++) if (occursOn(m, addDays(from, i))) return addDays(from, i);
  return m.day;
}

/** `hide`, kullanıcının Ayarlar’dan kapattığı bölümlerdir. */
export function search(s: State, query: string, today: Day, { limit = 8, hide = [] }: { limit?: number; hide?: HitKind[] } = {}): Hit[] {
  const words = fold(clean(query)).split(' ').filter(Boolean);
  if (!words.length) {
    return activeProjects(s).slice(0, limit).map((p) => ({ kind: 'project', id: p.id, title: p.name, projectId: p.id, day: null, done: false }));
  }
  const hits: (Hit & { score: number })[] = [], names = new Map(Object.values(s.projects).map((p) => [p.id, fold(p.name)]));
  type Row = { id: Id; projectId?: Id | null };
  const add = (kind: HitKind, row: Row, title: string, more: () => string[], rest: () => { day?: Day | null; done?: boolean; penalty?: number }) => {
    const projectId = kind === 'project' ? row.id : (row.projectId ?? null), score = rate(words, prepare(row, title, more), names.get(projectId ?? '') ?? '');
    if (!score) return;
    const { day = null, done = false, penalty = 0 } = rest();
    hits.push({ kind, id: row.id, title, projectId, day, done, score: score - penalty });
  };
  for (const p of Object.values(s.projects)) add('project', p, p.name, () => [p.note?.text ?? ''], () => ({ done: !!p.archivedAt, penalty: p.archivedAt ? 40 : 0 }));
  for (const t of Object.values(s.tasks)) {
    const more = () => [t.memo?.text ?? '', ...t.steps.map((g) => g.title), ...allSteps(t).map((x) => x.title), t.link ? `#${t.link.iid}` : ''];
    add('task', t, t.title, more, () => ({ day: t.day, done: !!t.doneAt, penalty: t.doneAt ? 45 : 0 }));
  }
  if (!hide.includes('wait')) for (const w of Object.values(s.waits)) add('wait', w, w.title, () => [], () => ({ done: !!w.doneAt, penalty: w.doneAt ? 45 : 0 }));
  for (const m of Object.values(s.meetings)) {
    add('meeting', m, m.title, () => [m.place ?? ''], () => {
      const day = shownDay(m, today);
      return { day, penalty: day < today ? Math.min(40, 10 + diffDays(day, today)) : 0 };
    });
  }
  for (const n of Object.values(s.notes)) add('note', n, noteName(s, n), () => [n.text], () => ({ day: n.day, penalty: 60 }));
  if (!hide.includes('message')) for (const m of Object.values(s.messages)) add('message', m, messageName(m), () => [m.author], () => ({ day: m.day, penalty: 80 }));
  return hits
    .sort((a, b) => b.score - a.score || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.title.localeCompare(b.title, 'tr'))
    .slice(0, limit)
    .map(({ score: _, ...hit }) => hit);
}
