// Takvimdeki teslimlerin ortak davranışı: ay hücresi, haftanın üstü ve alttaki listeler aynı adı, rengi ve tıklamayı kullanır.
import { diffDays, fmtDay } from '../../core/dates.ts';
import type { Delivery } from '../../core/my-issues.ts';
import type { Id } from '../../core/model.ts';
import { kindOf } from '../../core/team.ts';
import { a, nameOf } from '../lib/app.svelte.ts';
import { openLink, openMenu, taskMenu } from '../lib/menus.ts';

export const titleOf = (d: Delivery) => d.mine?.issue.title ?? d.tasks[0]!.title;
export const projectIdOf = (d: Delivery): Id | null => (d.mine ? d.mine.projectId : d.tasks[0]!.projectId);
/** Projenin adı. Projesi bilinmeyen GitLab işinde etiketindeki tür, o da yoksa boş. */
export const projectName = (d: Delivery) => (projectIdOf(d) ? nameOf(projectIdOf(d)) : d.mine ? kindOf(d.mine.issue.labels) : '');
export const toneOf = (d: Delivery) => (d.day < a.today ? 'late' : d.day === a.today ? 'today' : 'later');
/** Ekran okuyucuya ve üzerine gelene söylenen tam metin. */
export function spokenDue(d: Delivery): string {
  const late = diffDays(d.day, a.today);
  return [
    d.mine ? `#${d.mine.issue.iid} ${titleOf(d)}` : titleOf(d), projectName(d), late > 0 ? `son günü ${fmtDay(d.day)}, ${late} gün gecikti` : late ? `son gün ${fmtDay(d.day)}` : 'son gün bugün',
    d.mine?.mention && 'etiketlendin', d.mine && d.tasks.length > 0 && `görevin: ${d.tasks.map((t) => t.title).join(', ')}`,
  ].filter(Boolean).join(' · ');
}
/** GitLab işi tarayıcıda açılır, görev bulunduğu listede gösterilir. */
export const openDue = (d: Delivery) => (d.mine ? openLink(d.mine.issue.url) : a.reveal('task', d.tasks[0]!.id));
export const menuDue = (event: MouseEvent, d: Delivery) => { if (!d.mine) openMenu(event, d.tasks[0]!.title, taskMenu(d.tasks[0]!)); };
/** İşle aynı gün biten görev kendi listesinde gösterilir. Birden çoksa hangisi olduğu sorulur. */
export function openTasks(event: MouseEvent, d: Delivery) {
  if (d.tasks.length === 1) return a.reveal('task', d.tasks[0]!.id);
  openMenu(event, `#${d.mine!.issue.iid} işine bağlı görevler`, d.tasks.map((t) => ({ icon: 'flag', label: t.title, run: () => a.reveal('task', t.id) })));
}
