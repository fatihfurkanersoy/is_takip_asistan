// Haftanın ve projelerin düz Markdown kopyası. Obsidian’da [[proje]] bağlantılarıyla okunur.
import { attended, meetingsBetween, type Occurrence } from './calendar.ts';
import { addDays, clock, dayAt, dayName, fmtDay, fmtRange, weekDays, weekOf, yearOf, type Day } from './dates.ts';
import { activeProjects, allSteps, byPos, type Id, type Message, type Project, type State, type Task } from './model.ts';
import { byNewest, noteName } from './notes.ts';
import { openWaits, planned, progress, shelved } from './plan.ts';
import { messageLink, messageName } from './rocket.ts';
import { projectStatus } from './status.ts';
import { clean } from './text.ts';

/** Asistan yalnız bu satırı taşıyan dosyaların üzerine yazar. */
export const MARK = '<!-- Bu dosyayı Asistan yazar. Burada yapılan değişiklik Asistan’a geri dönmez. -->';

export function fileName(name: string) {
  const safe = clean(name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-'), 80).replace(/[. ]+$/, '');
  return !safe ? 'Adsız' : /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(safe) ? `${safe}_` : safe;
}
const escaped = (text: string) => text.replace(/</g, '\\<');
const plain = (text: string) => escaped(clean(text));
/** “18 Aralık’tan beri”, “4 Ekim’den beri”. */
const since = (day: Day) => {
  const text = fmtDay(day), last = text.match(/[aeıioöuü](?=[^aeıioöuü]*$)/i)![0], hard = /[çfhkpsşt]$/.test(text);
  return `${text}’${hard ? 't' : 'd'}${'aıou'.includes(last) ? 'an' : 'en'} beri`;
};

export function markdownFiles(s: State, now: number): Map<string, string> {
  const today = dayAt(now), projects = activeProjects(s), names = new Map<Id, string>(), used = new Set<string>();
  for (const p of projects) {
    const base = fileName(p.name);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    used.add(name.toLowerCase());
    names.set(p.id, name);
  }
  const tag = (id: Id | null) => {
    const p = s.projects[id ?? ''], name = names.get(id ?? '');
    return p && name ? ` · [[${name === p.name ? name : `${name}|${p.name}`}]]` : '';
  };
  const files = new Map<string, string>();
  for (const week of [-7, 0, 7].map((n) => addDays(weekOf(today), n))) files.set(`Haftalar/${week}.md`, weekFile(s, week, today, tag));
  for (const p of projects) files.set(`Projeler/${names.get(p.id)}.md`, projectFile(s, p, now));
  return files;
}

const page = (kind: string, title: string, blocks: (string[] | null)[]) =>
  [`---\nasistan: ${kind}\n---`, MARK, `# ${title}`, ...blocks.filter((b) => b?.length).map((b) => b!.join('\n'))].join('\n\n') + '\n';
const box = (done: unknown) => `- [${done ? 'x' : ' '}]`;
const dueOf = (t: Task) => (t.due && !t.doneAt ? ` · son gün ${fmtDay(t.due)}` : '');

function weekFile(s: State, week: Day, today: Day, tag: (id: Id | null) => string) {
  const line = (t: Task) => {
    const { done, total } = progress(t);
    return `${box(t.doneAt)} ${plain(t.title)}${total ? ` (${done}/${total})` : ''}${tag(t.projectId)}${dueOf(t)}`;
  };
  const meeting = (m: Occurrence) => {
    const more = [m.place && plain(m.place), attended(m) && 'katıldın'].filter(Boolean).join(', ');
    return `- ${clock(m.start)}–${clock(m.start + m.duration)} ${plain(m.title)}${more && ` (${more})`}${tag(m.projectId)}`;
  };
  const tasks = Object.values(s.tasks).filter((t) => !shelved(s, t.projectId)).map((t) => planned(t, today)).filter((t) => t.week === week).sort(byPos);
  const days = weekDays(week).map((day) => {
    const lines = [
      ...meetingsBetween(s, day, day).map(meeting),
      ...tasks.filter((t) => t.day === day).map(line),
    ];
    return lines.length ? [`## ${dayName(day)}, ${fmtDay(day)}`, '', ...lines] : null;
  });
  const loose = tasks.filter((t) => !t.day || t.carried).map(line), waits = week === weekOf(today) ? openWaits(s) : [];
  return page('hafta', `${fmtRange(week)} ${yearOf(addDays(week, 6))}`, [
    ...days, loose.length ? ['## Haftanın diğer işleri', '', ...loose] : null,
    waits.length ? ['## Bekleyenler', '', ...waits.map((w) => `- ${plain(w.title)}${tag(w.projectId)} · ${since(dayAt(w.since))}`)] : null,
  ]);
}

function projectFile(s: State, p: Project, now: number) {
  const tasks = Object.values(s.tasks).filter((t) => t.projectId === p.id).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || byPos(a, b));
  const block = (title: string, list: Task[]) => (list.length ? [`## ${plain(title)}`, '', ...list.flatMap(taskLines)] : null);
  const sections = Object.values(s.sections).filter((x) => x.projectId === p.id).sort(byPos), status = projectStatus(s, p.id, now);
  const notes = Object.values(s.notes).filter((n) => n.projectId === p.id).sort(byNewest);
  const messages = Object.values(s.messages).filter((m) => m.projectId === p.id).sort((a, b) => b.day.localeCompare(a.day));
  return page('proje', plain(p.name), [
    status.text ? [`**Kaldığın yer:** ${plain(status.text)}`] : null,
    ...sections.map((x) => block(x.title, tasks.filter((t) => t.sectionId === x.id))),
    block(sections.length ? 'Diğer işler' : 'Görevler', tasks.filter((t) => !t.sectionId)),
    notes.length ? ['## Notlar', '', notes.map((n) => `### ${fmtDay(n.day)} · ${plain(noteName(s, n))}\n\n${escaped(n.text)}`).join('\n\n')] : null,
    messages.length ? ['## Rocket.Chat', '', messages.map(messageLines).join('\n\n')] : null,
  ]);
}
function messageLines(m: Message): string {
  const link = messageLink(m.ref ?? ''), from = [plain(m.author), fmtDay(m.day)].filter(Boolean).join(', ');
  return [...escaped(messageName(m)).split('\n'), `— ${from}${link ? ` · [mesaja git](${link.href})` : ''}`].map((l) => `> ${l}`.trimEnd()).join('\n');
}
function taskLines(t: Task): string[] {
  const link = t.link ? ` · [#${t.link.iid}](${t.link.url})` : '';
  return [
    `${box(t.doneAt)} ${plain(t.title)}${link}${dueOf(t)}`, ...(t.memo ? [`  - _${plain(t.memo.text)}_`] : []),
    ...allSteps(t).map((x) => `  ${box(x.doneAt)} ${plain(x.title)}`),
  ];
}
