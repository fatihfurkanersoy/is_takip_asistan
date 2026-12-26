// “AI ile incele” açılınca seçili kayıtla aynı issue’ya ait olabilecek öbür günlük kayıtları.
// Yalnız GitLab’a girilmemiş ve issue’su seçilmemiş olanlara bakılır. Buradan hiçbir kayıt değişmez: listeyi kullanıcı düzeltir, bağı o kurar.
import { LIMITS } from './assist-limits.ts';
import { diffDays, type Day } from './dates.ts';
import { bareIssue, normalText, rank, type PoolIssue } from './match.ts';
import type { Id, Project, State, WorkEntry } from './model.ts';
import { fold } from './text.ts';
import { markOf } from './work.ts';

export interface Mate {
  id: Id; title: string; day: Day; project: string | null;
  /** Aynı adla ya da aynı görevle yazılmış. Modele sorulsa da aynı iş sayılır. */
  same: boolean;
  /** Yazılanlar modele sorulmadan da aynı işi gösteriyor. */
  close: boolean;
}
const nameOf = (e: Pick<WorkEntry, 'title'>) => fold(normalText(e.title));

/** Kayıt, sıralamada bir iş gibi durur: aynı ürün ve çalışma kuralları burada da geçer (match.ts). */
const asIssue = (e: WorkEntry, at: number): PoolIssue => ({ ...bareIssue({ project: '', iid: at, url: e.id }, 'assigned'), title: e.title, projectId: e.projectId });
const isAlike = (text: string, projectId: Id | null, others: PoolIssue[], projects: readonly Project[]) =>
  new Map(rank(text, { scope: '', issues: others, at: null }, { projects, projectId, prefs: [] }).map((r) => [r.issue.link.url, r]));

/**
 * Sorulabilecek kayıtlar, en yakını önce. Başka projeye yazılmış ya da adı bilinen başka bir ürünü söyleyen kayıt hiç gelmez.
 * Aynı adla ya da aynı görevle yazılan kayıt her zaman aynı iştir.
 */
export function matesOf(s: State, entry: WorkEntry, most: number = LIMITS.mates): Mate[] {
  const projects = Object.values(s.projects), name = nameOf(entry);
  const open = Object.values(s.workEntries).filter((e) => e.id !== entry.id && !e.link && markOf(e) === 'open' && !(e.projectId && entry.projectId && e.projectId !== entry.projectId));
  const issues = open.map(asIssue), toward = isAlike(entry.title, entry.projectId, issues, projects), self = [asIssue(entry, 0)];
  return open.flatMap((e) => {
    const same = nameOf(e) === name || (!!e.taskId && e.taskId === entry.taskId), r = toward.get(e.id);
    if (!same && !r) return [];
    // Kısa yazılan kayıt uzun olanı da anlatabilir, iki yönden biri yeter.
    const back = r?.near ? isAlike(e.title, e.projectId, self, projects).get(entry.id) : undefined, close = same || !!r?.strong || (!!r?.near && !!back?.strong);
    return [{ e, same, close, score: (same ? 100 : 0) + (close ? 10 : 0) + (r?.score ?? 0) + (e.projectId && e.projectId === entry.projectId ? 0.5 : 0) }];
  }).sort((a, b) => b.score - a.score || Math.abs(diffDays(a.e.day, entry.day)) - Math.abs(diffDays(b.e.day, entry.day)) || b.e.updatedAt - a.e.updatedAt || a.e.id.localeCompare(b.e.id))
    .slice(0, most).map(({ e, same, close }) => ({ id: e.id, title: e.title, day: e.day, project: s.projects[e.projectId ?? '']?.name ?? null, same, close }));
}
