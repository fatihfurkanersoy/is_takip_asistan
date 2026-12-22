// Sağ tık (ve klavyedeki menü tuşu) seçenekleri. Aynı işlemlerin düğmeyle yapılan yolu da vardır.
import { addDays, weekDays, weekOf, type Day } from '../../core/dates.ts';
import type { Meeting, Project, Section, Step, StepGroup, Task, Wait } from '../../core/model.ts';
import { planned } from '../../core/plan.ts';
import { a, attempt, type MenuItem } from './app.svelte.ts';
import { api } from './bridge.ts';

/** Adresi varsayılan tarayıcıda açar. */
export const openLink = (url: string) => void attempt(() => api.openLink(url));
const link = (url: string | null | undefined, label: string): MenuItem[] => (url ? [{ icon: 'git', label, run: () => openLink(url) }] : []);

export function taskMenu(t: Task): MenuItem[] {
  const id = t.id, p = planned(t, a.today), now = weekOf(a.today), shown = weekOf(a.day);
  const edit: MenuItem = { icon: 'edit', label: 'Düzenle', run: () => a.show({ type: 'edit', kind: 'task', id, day: null }) };
  const remove: MenuItem = { icon: 'trash', label: 'Sil', danger: true, run: () => void a.run({ type: 'task.remove', id }) };
  if (t.doneAt) return [{ icon: 'undo', label: 'Yeniden aç', run: () => void a.run({ type: 'task.done', id, done: false }) }, ...link(t.link?.url, 'GitLab’da aç'), null, remove];
  const plan = (day: Day) => void a.run({ type: 'task.plan', id, day });
  const week = (day: Day | null) => void a.run({ type: 'task.plan', id, week: day });
  return [
    { icon: 'target', label: a.focus?.id === id ? 'Odağa dön' : 'Odaklan', run: () => void a.open(id) }, edit, ...link(t.link?.url, 'GitLab’da aç'),
    null, { days: weekDays(shown), current: p.day, run: plan },
    ...(p.day ? [{ icon: 'down', label: 'Günü kaldır', run: () => void a.run({ type: 'task.plan', id, day: null }) } as const] : []),
    ...(p.week !== now ? [{ icon: 'calendar', label: 'Bu haftaya al', run: () => week(now) } as const] : []),
    ...(p.week !== addDays(now, 7) ? [{ icon: 'arrow', label: 'Gelecek haftaya bırak', run: () => week(addDays(now, 7)) } as const] : []),
    ...(p.week ? [{ icon: 'layers', label: 'Plandan çıkar', run: () => week(null) } as const] : []),
    null, remove,
  ];
}
export const waitMenu = (w: Wait): MenuItem[] => [
  { icon: 'edit', label: 'Düzenle', run: () => a.show({ type: 'edit', kind: 'wait', id: w.id, day: null }) },
  null, { icon: 'trash', label: 'Sil', danger: true, run: () => void a.run({ type: 'wait.remove', id: w.id }) },
];
export function meetingMenu(m: Pick<Meeting, 'id' | 'repeat'>, day: Day): MenuItem[] {
  const remove = (only: boolean) => void a.run({ type: 'meeting.remove', id: m.id, from: day, only });
  return [
    { icon: 'edit', label: 'Düzenle', run: () => a.show({ type: 'edit', kind: 'meeting', id: m.id, day }) }, null,
    ...(m.repeat
      ? [
          { icon: 'trash', label: 'Yalnız bu günü sil', danger: true, run: () => remove(true) } as const,
          { icon: 'trash', label: 'Tüm tekrarları sil', danger: true, run: () => remove(false) } as const,
        ]
      : [{ icon: 'trash', label: 'Sil', danger: true, run: () => remove(false) } as const]),
  ];
}
export const projectMenu = (p: Project): MenuItem[] => [
  { icon: 'out', label: 'Aç', run: () => a.go('projects', p.id) },
  { icon: 'edit', label: 'Kaldığın yeri yaz', run: () => a.show({ type: 'note', projectId: p.id }) },
  { icon: 'gear', label: 'Projeyi düzenle', run: () => a.show({ type: 'project', id: p.id }) },
  ...(p.wiki ? [{ icon: 'book', label: 'Wiki’yi aç', run: () => openLink(p.wiki!) } as const] : []),
  null,
  { icon: 'box', label: p.archivedAt ? 'Raftan indir' : 'Rafa kaldır', run: () => void a.run({ type: 'project.archive', id: p.id, archived: !p.archivedAt }) },
  { icon: 'trash', label: 'Projeyi sil', danger: true, run: () => void a.run({ type: 'project.remove', id: p.id }) },
];
export const sectionMenu = (s: Section, rename: () => void): MenuItem[] => [
  { icon: 'edit', label: 'Adını değiştir', run: rename },
  null, { icon: 'trash', label: 'Başlığı sil', danger: true, run: () => void a.run({ type: 'section.remove', id: s.id }) },
];
export const stepMenu = (task: Task, s: Step): MenuItem[] => [
  { icon: 'edit', label: 'Düzenle', run: () => (a.entry = 'edit:' + s.id) },
  { icon: 'trash', label: 'Sil', danger: true, run: () => void a.run({ type: 'step.remove', id: task.id, step: s.id }) },
];
export const groupMenu = (task: Task, g: StepGroup): MenuItem[] => [
  { icon: 'plus', label: 'Adım ekle', run: () => (a.entry = g.id) },
  { icon: 'edit', label: 'Adını değiştir', run: () => (a.entry = 'edit:' + g.id) },
  { icon: 'trash', label: 'Sil', danger: true, run: () => void a.run({ type: 'group.remove', id: task.id, group: g.id }) },
];

/** Menüyü farenin ya da düğmenin yanında açar. */
export function openMenu(event: MouseEvent, label: string, items: MenuItem[]) {
  event.preventDefault();
  event.stopPropagation();
  const from = document.activeElement as HTMLElement | null;
  const box = event.type === 'contextmenu' && (event.clientX || event.clientY) ? null : (event.currentTarget as HTMLElement).getBoundingClientRect();
  a.menu = { x: box ? box.left : event.clientX, y: box ? box.bottom + 4 : event.clientY, items, label, from };
}
