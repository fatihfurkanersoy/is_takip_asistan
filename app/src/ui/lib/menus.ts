// Sağ tık (ve klavyedeki menü tuşu) seçenekleri. Aynı işlemlerin düğmeyle yapılan yolu da vardır.
import { addDays, dayAt, fmtNear, weekDays, weekOf, type Day } from '../../core/dates.ts';
import { byPos, type Id, type Meeting, type Project, type Section, type Step, type StepGroup, type Suggestion, type Task, type Wait, type WorkEntry } from '../../core/model.ts';
import { canLeave, planned } from '../../core/plan.ts';
import { isBacked } from '../../core/time-sync.ts';
import { a, attempt, hasNote, type MenuItem, type OpenMenu } from './app.svelte.ts';
import { api } from './bridge.ts';
import { logMeeting } from './logging.ts';
import { KEEP, times } from './times.svelte.ts';

/** Adresi varsayılan tarayıcıda açar. */
export const openLink = (url: string) => void attempt(() => api.openLink(url));
/** Seçilen maddenin kendi seçenekleri, aynı yerde açılır. */
let last: Omit<OpenMenu, 'items' | 'label'>;
export const submenu = (label: string, items: MenuItem[]) => (a.menu = { ...last, label, items });
export const headingsOf = (projectId: Id | null) => Object.values(a.state.sections).filter((s) => s.projectId === projectId).sort(byPos);
/** Projenin başlıkları arasından seçtirir. */
const headings = (projectId: Id, current: Id | null, pick: (sectionId: Id | null) => void): MenuItem[] =>
  headingsOf(projectId).map((s): MenuItem => ({ icon: s.id === current ? 'check' : 'layers', label: s.title, run: () => pick(s.id) }));

const link = (url: string | null | undefined, label: string): MenuItem[] => (url ? [{ icon: 'git', label, run: () => openLink(url) }] : []);

type Row = Exclude<MenuItem, null | { days: Day[] }>;
/** Göreve kaynak olan Chat konuşmaları, yenisi önce. */
export function talksOf(taskId: Id): Row[] {
  const links = Object.values(a.state.chatLinks).filter((x) => x.kind === 'task' && x.record === taskId).sort((x, y) => y.createdAt - x.createdAt);
  return links.map((x): Row => ({ icon: 'chat', label: links.length > 1 ? `Chat’teki konuşma · ${fmtNear(dayAt(x.createdAt), a.today)}` : 'Chat’teki konuşma', run: () => a.openTalk(x.id) }));
}
export function taskMenu(t: Task): MenuItem[] {
  const id = t.id, p = planned(t, a.today), now = weekOf(a.today), shown = weekOf(a.day);
  const edit: MenuItem = { icon: 'edit', label: 'Düzenle', run: () => a.show({ type: 'edit', kind: 'task', id, day: null }) };
  const remove: MenuItem = { icon: 'trash', label: 'Sil', danger: true, run: () => void a.run({ type: 'task.remove', id }) };
  if (t.doneAt) return [{ icon: 'undo', label: 'Yeniden aç', run: () => void a.run({ type: 'task.done', id, done: false }) }, ...link(t.link?.url, 'GitLab’da aç'), ...talksOf(id), null, remove];
  const plan = (day: Day) => void a.run({ type: 'task.plan', id, day });
  const week = (day: Day | null) => void a.run({ type: 'task.plan', id, week: day });
  const toHeading = () => {
    const list = headings(t.projectId!, t.sectionId, (sectionId) => void a.run({ type: 'task.move', id, sectionId }));
    submenu(`Başlığa taşı, ${t.title}`, [
      ...list, ...(list.length ? [null] : []),
      { icon: 'plus', label: 'Yeni başlık…', run: () => a.show({ type: 'edit', kind: 'task', id, day: null, ask: 'heading' }) },
      ...(t.sectionId ? [{ icon: 'x', label: 'Başlıktan çıkar', run: () => void a.run({ type: 'task.move', id, sectionId: null }) } as const] : []),
    ]);
  };
  return [
    { icon: 'target', label: a.focus?.id === id ? 'Odağa dön' : 'Odaklan', run: () => void a.open(id) }, edit, ...link(t.link?.url, 'GitLab’da aç'), ...talksOf(id),
    null, { days: weekDays(shown), current: p.day, run: plan },
    ...(p.day && canLeave(p, p.day) ? [{ icon: 'down', label: 'Günü kaldır', run: () => void a.run({ type: 'task.plan', id, day: null }) } as const] : []),
    ...(p.week !== now ? [{ icon: 'calendar', label: 'Bu haftaya al', run: () => week(now) } as const] : []),
    ...(p.week !== addDays(now, 7) ? [{ icon: 'arrow', label: 'Gelecek haftaya bırak', run: () => week(addDays(now, 7)) } as const] : []),
    ...(p.week ? [{ icon: 'undo', label: 'Plandan çıkar', run: () => week(null) } as const] : []),
    null, ...(t.projectId ? [{ icon: 'layers', label: 'Başlığa taşı…', run: toHeading } as const] : []),
    { icon: 'git', label: t.link ? 'GitLab işini değiştir…' : 'GitLab işi bağla…', run: () => a.show({ type: 'edit', kind: 'task', id, day: null, ask: 'issue' }) },
    null, remove,
  ];
}
/** Önerinin sürüklemeden yapılan yolu: güne, haftaya, başlığa ya da yalnız projeye. */
export function offerMenu(x: Suggestion): MenuItem[] {
  const id = x.id, list = x.projectId ? headings(x.projectId, null, (sectionId) => void a.run({ type: 'suggestion.take', id, sectionId })) : [];
  return [
    ...link(x.link?.url, 'GitLab’da aç'), ...(x.link ? [null] : []),
    { days: weekDays(a.today), current: null, run: (day) => void a.run({ type: 'suggestion.take', id, day }) },
    { icon: 'calendar', label: 'Bu haftaya ekle', run: () => void a.run({ type: 'suggestion.take', id }) },
    ...(list.length ? [{ icon: 'layers', label: 'Başlığa ekle…', run: () => submenu(`Başlığa ekle, ${x.title}`, list) } as const] : []),
    ...(x.projectId ? [{ icon: 'plus', label: 'Yalnız projeye ekle', run: () => void a.run({ type: 'suggestion.take', id, week: null }) } as const] : []),
    null,
    x.state === 'skipped'
      ? { icon: 'undo', label: 'Önerilere geri al', run: () => void a.run({ type: 'suggestion.back', id }) }
      : { icon: 'x', label: 'Öneriyi geç', run: () => void a.run({ type: 'suggestion.skip', id }) },
  ];
}
export const waitMenu = (w: Wait): MenuItem[] => [
  { icon: 'edit', label: 'Düzenle', run: () => a.show({ type: 'edit', kind: 'wait', id: w.id, day: null }) },
  null, { icon: 'trash', label: 'Sil', danger: true, run: () => void a.run({ type: 'wait.remove', id: w.id }) },
];
export function meetingMenu(m: Pick<Meeting, 'id' | 'repeat' | 'duration'>, day: Day): MenuItem[] {
  const { id, duration } = m;
  const remove = (only: boolean) => void a.run({ type: 'meeting.remove', id: m.id, from: day, only });
  return [
    { icon: 'list', label: hasNote({ id: m.id, day }) ? 'Notu aç' : 'Not al', run: () => a.show({ type: 'meeting', id: m.id, day, ask: 'note' }) },
    ...(day <= a.today
      ? [{ icon: 'clock', label: 'Günlüğe yaz', run: () => { a.show({ type: 'meeting', id, day }); logMeeting({ id, day, duration }); } } as const]
      : []),
    { icon: 'edit', label: 'Düzenle', run: () => a.show({ type: 'edit', kind: 'meeting', id: m.id, day }) }, null,
    ...(m.repeat
      ? [
          { icon: 'trash', label: 'Yalnız bu günü sil', danger: true, run: () => remove(true) } as const,
          { icon: 'trash', label: 'Tüm tekrarları sil', danger: true, run: () => remove(false) } as const,
        ]
      : [{ icon: 'trash', label: 'Sil', danger: true, run: () => remove(false) } as const]),
  ];
}
/** Günlük satırı. Görevin kendisine dokunan tek seçenek odaklanmaktır. */
export function workMenu(e: WorkEntry, edit: () => void): MenuItem[] {
  const id = e.id, state = times.markOf(e), loose = times.isLoose(e), twin = times.twinOf(id), task = a.state.tasks[e.taskId ?? ''], press = () => void times.press(e, edit), changed = state === 'changed' && times.isTrouble(id);
  return [
    { icon: 'edit', label: 'Düzenle', run: edit }, ...link(e.link?.url, 'GitLab’da aç'),
    ...(task && !task.doneAt ? [{ icon: 'target', label: 'Göreve odaklan', run: () => void a.open(task.id) } as const] : []),
    null,
    ...(twin?.log ? [{ icon: 'check', label: KEEP, run: () => void a.run({ type: 'time.leave', id: twin.log! }) } as const] : []),
    ...(twin ? [{ icon: 'calendar', label: 'Öbür güne bak', run: () => void times.open(id) } as const] : []),
    ...(times.work(id) || (twin && times.isHeld(e)) ? [] : changed || times.isHeld(e) ? [{ icon: 'caution', label: 'GitLab farkına bak', run: () => void times.open(id) } as const]
      : state === 'done' || state === 'hand' ? [{ icon: 'x', label: loose ? 'Tiki kaldır' : 'GitLab işaretini kaldır', run: press } as const]
      : [{ icon: state === 'open' && times.sends(e.link) ? 'arrow' : 'check', label: state === 'kept' ? 'İşareti geri koy' : times.sends(e.link) && state === 'open' ? 'GitLab’a gönder' : loose ? 'Tikle' : 'GitLab’a girdim', run: press } as const]),
    ...(state === 'changed' && !changed ? [{ icon: 'x', label: 'GitLab işaretini kaldır', run: () => void a.run({ type: 'work.mark', id, done: false }) } as const] : []),
    null, ...(isBacked(e) ? [{ icon: 'eye', label: 'Günlükten gizle', run: () => void a.run({ type: 'work.hide', id }) } as const] : []),
    { icon: 'trash', label: isBacked(e) ? 'Sil…' : 'Sil', danger: true, run: () => void times.remove(e) },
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
export const sectionMenu = (s: Section, rename: () => void, bind: () => void): MenuItem[] => [
  ...link(s.link?.url, 'GitLab’da aç'),
  { icon: 'edit', label: 'Adını değiştir', run: rename },
  { icon: 'git', label: s.link ? 'GitLab işini değiştir…' : 'GitLab işi bağla…', run: bind },
  ...(s.link ? [{ icon: 'x', label: 'GitLab bağını kaldır', run: () => void a.run({ type: 'section.link', id: s.id, link: null }) } as const] : []),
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
  last = { x: box ? box.left : event.clientX, y: box ? box.bottom + 4 : event.clientY, from };
  a.menu = { ...last, items, label };
}
