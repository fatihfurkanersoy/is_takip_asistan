// GitLab’dan okunan bilginin kişisel kayıtlara nasıl yansıyacağı.
// Hiçbir iş kendiliğinden eklenmez ya da bitmez: yalnız öneri çıkar, karar kullanıcınındır.
import type { Context } from './commands.ts';
import { dayAt, type Day } from './dates.ts';
import { GROUPS, groupOf } from './match.ts';
import { withDue } from './plan.ts';
import { Draft, same, type Activity, type Change, type Id, type IssueLink, type Project, type State, type StepGroup, type Suggestion, type Task, type WorkLink } from './model.ts';
import { issueDue } from './team.ts';
import { capitalize, clean, fold } from './text.ts';

export interface RawIssue {
  project_id: number; iid: number; title: string; description: string | null; state: 'opened' | 'closed'; labels: string[];
  milestone: { title: string; due_date: string | null } | null; due_date: string | null; web_url: string;
  created_at: string | null; updated_at: string | null; closed_at: string | null;
  references?: { full: string }; time_stats?: { time_estimate: number; total_time_spent: number };
}
export interface RawMerge {
  id: number; title: string; description: string | null; merged_at: string | null; source_branch: string; web_url: string; references?: { full: string };
}
export interface RawPush {
  /** Gönderimin yapıldığı deponun yolu. */
  path: string; created_at: string;
  push_data: { commit_count: number; ref: string | null; ref_type: string; commit_title: string | null };
}
export interface Reading {
  /** Okunan sunucunun, kullanıcının yazdığı adresi. */
  server: string;
  /** Bağlı projenin yolu. Öneriler yalnız ondan gelir. */
  project: string;
  /** Bana atandığı doğrulanan açık işler, en son değişen önce. */
  issues: RawIssue[];
  /** Yerelde bir göreve ya da başlığa bağlı olup yukarıda olmayanlar. */
  linked: RawIssue[];
  /** Projenin, bu okumada hâlâ benim ve açık olup olmadığı anlaşılamayan işleri. Yeni öneriye dönüşmez, varsa eski önerisi olduğu gibi durur. */
  unsure: number[];
  merges: RawMerge[]; pushes: RawPush[];
}

const key = (text: string) => fold(text).replace(/[^\p{L}\p{N}]+/gu, '');
const lastPart = (text: string, mark: string) => text.split(mark).at(-1)!;
export const pathOf = (x: { references?: { full: string }; web_url: string }) =>
  x.references?.full.split(/[#!]/)[0] || (URL.parse(x.web_url)?.pathname.split('/-/')[0]!.replace(/^\/+/, '') ?? '');
/** GitLab yolları büyük küçük harf ayırmaz, elle yapıştırılan adres farklı yazılmış olabilir. */
const norm = (name: string) => name.toLowerCase();
/** Adresin gösterdiği yer: sunucu, varsa kurulduğu alt klasör ve proje. http ile https aynı sunucudur. */
export const siteOf = (url: string) => norm(url.split('/-/')[0]!).replace(/^https?:\/\//, '').replace(/\/+$/, '');
/** İşin kimliği. Aynı proje yolu ve numara, başka sunucuda başka bir iştir. */
export const linkKey = (l: WorkLink) => `${siteOf(l.url)}#${l.iid}`;
export const sameIssue = (a: WorkLink | null, b: WorkLink | null) => !!a && !!b && linkKey(a) === linkKey(b);
/** Adresin sunucu bölümü, projesiz: “git.sirket.test” ya da “sirket.test/gitlab”. */
function rootOf({ url, project }: Pick<WorkLink, 'url' | 'project'>): string | null {
  const site = siteOf(url), path = `/${norm(project)}`;
  return site.endsWith(path) ? site.slice(0, -path.length) : null;
}
/** Sunucunun bilinen adresleri. GitLab kendine kullanıcının yazdığından farklı bir ad verebilir, okunan işler o adı taşır. */
const rootsOf = (server: string, read: Pick<WorkLink, 'url' | 'project'>[]) => [...new Set([siteOf(server), ...read.map(rootOf)])].filter((x) => x !== null);
/** Bağlı sunucunun adresleri. Öneriler ve süre kayıtları yalnız ondan gelir. */
const homeRoots = (s: State, server: string) => rootsOf(server, [
  ...Object.values(s.suggestions).map((x) => (x.source === 'gitlab' ? x.link : null)).filter((l) => l !== null), ...Object.values(s.timeLogs).map(({ url, scope }) => ({ url, project: scope.split('|')[0]! })),
]);
const sitesOf = (roots: string[], project: string) => roots.map((root) => `${root}/${norm(project)}`);
/** Bağlı projedeki işlerin kimlikleri, `linkKey` biçiminde. Sunucu kendine başka bir ad verdiyse iş iki adla da tanınır. */
export function keysIn(s: State, server: string, project: string): (iid: number) => string[] {
  const sites = sitesOf(homeRoots(s, server), project);
  return (iid) => sites.map((site) => `${site}#${iid}`);
}
/** Bağlantı, bağlı sunucudaki bağlı projenin bir işini mi gösteriyor? Süre yalnız böyle bir işe yazılır. */
export function isHome(s: State, server: string, project: string): (link: WorkLink | null) => boolean {
  const sites = new Set(sitesOf(homeRoots(s, server), project));
  return (link) => !!link && sites.has(siteOf(link.url));
}
/** Atanan işten çıkan öneri mi? “Bitti mi?” soruları değildir. */
const isOffer = (x: Suggestion): x is Suggestion & { link: IssueLink } => x.id.startsWith('gl:is:') && !!x.link;
export const timeOf = (value: string | null) => Date.parse(value ?? '') || 0;
/** Son gününü kullanıcı hiç koymadıysa ve kaldırmadıysa görev, bağlı işin tarihini izler. */
export const followsIssue = (t: Pick<Task, 'link' | 'due' | 'dueSetAt'>) => !!t.link && t.dueSetAt == null && t.due === (t.link.due ?? null);
const kindsOf = (labels: string[]) => labels.filter((l) => groupOf(l) !== null);
const toLink = (i: RawIssue): IssueLink => ({
  project: pathOf(i), iid: i.iid, url: i.web_url, state: i.state, due: issueDue(i),
  spent: i.time_stats?.total_time_spent ?? 0, estimate: i.time_stats?.time_estimate ?? 0, at: timeOf(i.updated_at) || timeOf(i.created_at),
  title: clean(i.title, 200), labels: kindsOf(i.labels),
});

/** “X — Termokapül okuma”, “X: okuma” ve “[X] okuma” biçimlerinde baştaki adı ayırır. */
export function splitTitle(title: string): { prefix: string | null; rest: string } {
  const text = clean(title, 200);
  const m = /^\[([^\]]{1,40})\]\s*(.+)$/.exec(text) ?? /^(.{1,40}?)(?:\s[—–|-]\s|:\s)\s*(.+)$/.exec(text);
  return m ? { prefix: m[1]!.trim(), rest: m[2]! } : { prefix: null, rest: text };
}

/** Kullanıcının projeye yazdığı etiket ve depolar, proje adından önce gelir. Birden çok proje uyarsa seçim yapılmaz. */
function findProject(projects: Project[], hints: (string | null)[]): Project | null {
  const wanted = new Set(hints.flatMap((h) => (h ? [key(h), key(lastPart(h, '::')), key(lastPart(h, '/'))] : [])));
  const matching = (names: (p: Project) => string[]) => projects.filter((p) => names(p).some((n) => wanted.has(key(n))));
  const chosen = matching((p) => [...p.labels, ...p.repos, ...p.repos.map((r) => lastPart(r, '/'))]);
  const hits = chosen.length ? chosen : matching((p) => [p.name]);
  return hits.length === 1 ? hits[0]! : null;
}
/** İşin kullanıcının hangi projesine ait olduğu. Başlıktaki ad açıkça yazılmıştır, etiketlere ancak o yoksa ya da tanınmıyorsa bakılır. */
export const projectOfIssue = (projects: Project[], title: string, labels: string[]) => findProject(projects, [splitTitle(title).prefix]) ?? findProject(projects, labels);
export const sameName = (a: string, b: string) => key(a) === key(b);
const calledBy = (p: Project, name: string) => [p.name, ...p.labels, ...p.repos.map((r) => lastPart(r, '/'))].some((n) => sameName(n, name));
/** İşin projesi ve başlığı. Projenin adı başta ayrıca yazıyorsa düşer, yanında zaten görünür. */
export function placeIssue(projects: Project[], title: string, labels: string[]): { project: Project | null; title: string } {
  const { prefix, rest } = splitTitle(title), project = projectOfIssue(projects, title, labels);
  return { project, title: project && prefix && calledBy(project, prefix) ? capitalize(rest) : clean(title, 200) };
}

/** Projesi bilinmeyen öneriler: proje eklenince ya da adı ve etiketi değişince, sonraki okumayı beklemeden yerini bulur. */
export function placeOffers(d: Draft) {
  for (const x of d.all('suggestions')) {
    if (x.projectId || x.source !== 'gitlab' || x.kind !== 'task' || x.state === 'taken') continue;
    const { prefix, rest } = splitTitle(x.title), p = findProject(d.all('projects'), [prefix]);
    if (p) d.patch('suggestions', x.id, { projectId: p.id, title: calledBy(p, prefix!) ? capitalize(rest) : x.title });
  }
}

const MAX_STEPS = 20;
const plain = (text: string) =>
  clean(text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|~~|`)/g, '').replace(/(?<!\w)\*([^*]+)\*(?!\w)/g, '$1'), 200);

/** Açıklamadaki madde listesi ya da birkaç kısa satır, işin alt adımlarına dönüşür. */
export function stepsFrom(description: string | null, ctx: Pick<Context, 'now' | 'id'>): StepGroup[] {
  const lines = (description ?? '').replace(/<!--[\s\S]*?-->|```[\s\S]*?```/g, '').split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());
  const groups: StepGroup[] = [];
  let title = 'Adımlar', left = MAX_STEPS;
  const add = (text: string, done: boolean) => {
    const name = plain(text);
    if (!name || left-- <= 0) return;
    if (groups.at(-1)?.title !== title) groups.push({ id: ctx.id(), title, items: [] });
    groups.at(-1)!.items.push({ id: ctx.id(), title: name, doneAt: done ? ctx.now : null });
  };
  for (const line of lines) {
    const heading = /^#{1,6}\s+(.+)$/.exec(line), item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.+)$/.exec(line);
    if (heading) title = clean(plain(heading[1]!), 80) || title;
    else if (item) add(item[2]!, item[1]?.toLowerCase() === 'x');
  }
  if (groups.length) return groups;
  const short = lines.filter((l) => !l.startsWith('#'));
  if (short.length < 2 || short.length > 12 || short.some((l) => l.length > 90)) return [];
  title = 'Adımlar';
  for (const line of short) add(line, false);
  return groups;
}
const outline = (groups: StepGroup[]) => groups.map((g) => [g.title, g.items.map((x) => [x.title, !!x.doneAt])]);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Birleştirme isteği bu işin numarasını anıyor mu? Başka sunucunun ya da başka deponun aynı numaralı işi sayılmaz. */
function mentions(m: RawMerge, link: IssueLink, roots: string[]): boolean {
  const site = siteOf(link.url), root = roots.find((x) => site.startsWith(`${x}/`));
  if (root === undefined) return false;
  const path = site.slice(root.length + 1), project = escape(path), here = norm(pathOf(m)) === path, text = `${m.title}\n${m.description ?? ''}`;
  const address = new RegExp(`([^\\s<>()]*)/${project}/-/(?:issues|work_items)/${link.iid}(?!\\d)`, 'gi');
  for (const [, server] of text.matchAll(address)) if (!server || roots.includes(siteOf(server.replace(/^.*(?=https?:)/i, '')))) return true;
  const reference = new RegExp(`(?<![\\w/.-])(?:${project}|${escape(lastPart(path, '/'))}${here ? '|' : ''})#${link.iid}(?!\\d)`, 'i');
  return reference.test(text) || (here && m.source_branch.startsWith(`${link.iid}-`));
}

/** Hâlâ açık görevlerin ve başlıkların bu sunucuda bağlı olduğu işler, GitLab projesine göre. */
export function linkedIssues(s: State, server: string): Map<string, number[]> {
  const out = new Map<string, number[]>(), roots = homeRoots(s, server);
  for (const { link } of [...Object.values(s.tasks).filter((t) => !t.doneAt), ...Object.values(s.sections)]) {
    if (!link || !roots.includes(rootOf(link) ?? '')) continue;
    const list = out.get(link.project) ?? [];
    if (!list.includes(link.iid)) out.set(link.project, [...list, link.iid].sort((a, b) => a - b));
  }
  return out;
}

/** Bu projeden daha önce önerilmiş işlerin numaraları; alınanlar ve geçilenler de içinde. */
export function offeredIssues(s: State, server: string, project: string): number[] {
  const sites = sitesOf(homeRoots(s, server), project);
  return Object.values(s.suggestions).filter(isOffer).filter((x) => sites.includes(siteOf(x.link.url))).map((x) => x.link.iid).sort((a, b) => a - b);
}

/** GitLab’dan okunan, henüz göreve dönüşmemiş işler: geçilenler de içinde, en son değişen önce. */
export const knownIssues = (s: State) =>
  Object.values(s.suggestions).filter((x) => x.source === 'gitlab' && x.kind === 'task' && x.link && x.state !== 'taken')
    .sort((a, b) => (b.link!.at ?? 0) - (a.link!.at ?? 0));

/** Projesi bulunamayan işler, başlıklarının önündeki ada göre. Kalabalık olan önce gelir, önünde ad olmayanlar sonda. */
export function unplaced(s: State): { name: string | null; titles: string[] }[] {
  const lost = knownIssues(s).filter((x) => !x.projectId).map((x) => splitTitle(x.title));
  return [...Map.groupBy(lost, (x) => key(x.prefix ?? '')).values()].map((l) => ({ name: l[0]!.prefix, titles: l.map((x) => x.rest) }))
    .sort((a, b) => Number(!a.name) - Number(!b.name) || b.titles.length - a.titles.length);
}

/**
 * Yazılan ya da yapıştırılan iş: tam adresi, “ekip/isler#31” ya da “#31”.
 * Yalnız numara yazıldıysa bilinen işlere, sonra işlerin durduğu projeye bakılır. Ayrıntılar sonraki okumada dolar.
 */
export function parseIssue(text: string, s: State, home: { url: string; project: string | null } | null): IssueLink | null {
  const typed = text.trim();
  const known = [...knownIssues(s), ...Object.values(s.tasks), ...Object.values(s.sections)].map((x) => x.link).filter((l) => l !== null);
  const make = (server: string, project: string, iid: number): IssueLink | null => {
    if (iid < 1) return null;
    const link: IssueLink = { project, iid, url: `${server}/${project}/-/issues/${iid}`, state: 'opened', due: null, spent: 0, estimate: 0 };
    const sites = sitesOf(server === home?.url ? homeRoots(s, server) : [siteOf(server)], project);
    return known.find((l) => l.iid === iid && sites.includes(siteOf(l.url))) ?? link;
  };
  const u = /\/-\/(?:issues|work_items)\/\d/.test(typed) && !/\s/.test(typed) ? URL.parse(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`) : null;
  if (u) {
    const [, path, iid] = /^(.+?)\/-\/(?:issues|work_items)\/(\d+)\/?$/.exec(decodeURI(u.pathname)) ?? [];
    if (!path || !['http:', 'https:'].includes(u.protocol)) return null;
    const full = `${u.host}${path}`, server = home && `${norm(full)}/`.startsWith(`${siteOf(home.url)}/`) ? home.url : u.origin;
    return make(server, full.slice(siteOf(server).length + 1), Number(iid));
  }
  const named = /^([\w.-]+(?:\/[\w.-]+)+)#(\d+)$/.exec(typed), number = /^#(\d+)(?:\s.*)?$|^(\d+)$/.exec(typed);
  if (named) return home && make(home.url, named[1]!, Number(named[2]));
  if (!number) return null;
  const iid = Number(number[1] ?? number[2]), hits = known.filter((l) => l.iid === iid);
  if (home?.project) return make(home.url, home.project, iid);
  return new Set(hits.map(linkKey)).size === 1 ? hits[0]! : null;
}

/** Görevin işi: kendi bağı, yoksa başlığınınki. Yeni süreler buraya yazılır. */
export const issueOf = (t: Pick<Task, 'link' | 'sectionId'> | undefined, sections: State['sections']): IssueLink | null => t?.link ?? sections[t?.sectionId ?? '']?.link ?? null;
/** Aynı kural, komutun daha kaydedilmemiş değişiklikleriyle. */
export const taskIssue = (d: Draft, t: Task | undefined): IssueLink | null => t?.link ?? d.get('sections', t?.sectionId ?? null)?.link ?? null;
/** İki işin ürünü, platformu ve türü aynı mı? Üçünden biri eksikse aynı sayılmaz. */
function sameKind(a: IssueLink, b: IssueLink): boolean {
  const of = (link: IssueLink, group: string) => (link.labels ?? []).filter((l) => groupOf(l) === group).sort().join('\n');
  return GROUPS.every((g) => of(a, g) !== '' && of(a, g) === of(b, g));
}
export interface Rivals { task: Task; link: IssueLink | null; issues: (Suggestion & { link: IssueLink })[] }
/**
 * Görevle aynı adı taşıyan, kullanıcıya atanmış ve daha hiçbir göreve bağlanmamış işler.
 * Bağı olan görevde ancak iş aynı GitLab projesindeyse ve üç etiketi de tutuyorsa sayılır. Bağ hiçbirinde kendiliğinden değişmez.
 */
export function rivalsOf(tasks: readonly Task[], offers: readonly Suggestion[], sections: State['sections']): Rivals[] {
  const named = Map.groupBy(offers.filter(isOffer).filter((x) => x.state === 'open'), (x) => key(x.title));
  return tasks.filter((t) => !t.doneAt).flatMap((task) => {
    const link = issueOf(task, sections), fits = (x: Suggestion & { link: IssueLink }) => (link ? siteOf(x.link.url) === siteOf(link.url) && sameKind(x.link, link) : x.projectId === task.projectId);
    const issues = (named.get(key(task.title)) ?? []).filter((x) => !sameIssue(x.link, link) && !task.declined?.includes(linkKey(x.link)) && fits(x)).sort((a, b) => a.link.iid - b.link.iid);
    return issues.length ? [{ task, link, issues }] : [];
  });
}
export interface FirstDue { link: IssueLink; due: Day; task: Id | null }
/** İzlenen açık işler: bitmemiş görevlerin ve başlıkların işleri ile geçilmemiş öneriler. */
function watched(s: State): Map<string, { link: IssueLink; task: Id | null }> {
  const rows = [
    ...Object.values(s.suggestions).filter(isOffer).filter((x) => x.state === 'open').map((x) => ({ link: x.link, task: null })),
    ...Object.values(s.sections).map((x) => ({ link: x.link, task: null })), ...Object.values(s.tasks).filter((t) => !t.doneAt).map((t) => ({ link: t.link, task: t.id })),
  ];
  return new Map(rows.flatMap(({ link, task }) => (link?.state === 'opened' ? [[linkKey(link), { link, task }] as const] : [])));
}
/** Daha önce okunmuş ve tarihsiz olan işlerden bu okumada son günü gelenler. İlk kez görülen iş haber değildir. */
export function firstDues(before: State, after: State): FirstDue[] {
  const old = watched(before);
  return [...watched(after)].flatMap(([key, { link, task }]) => {
    const was = old.get(key)?.link;
    return was?.at && !was.due && link.due ? [{ link, due: link.due, task }] : [];
  }).sort((a, b) => a.due.localeCompare(b.due) || a.link.iid - b.link.iid);
}
/** Seçilen işe geçen görev. Son gününü kullanıcı koymadıysa yeni işinkini izler. */
export const linkedTo = (t: Task, link: IssueLink, today: Day): Task => ({ ...(!t.doneAt && t.dueSetAt == null && (followsIssue(t) || (!t.due && link.due)) ? withDue(t, link.due, today) : t), link });

/** Okunan bilginin kayıtlarda yaptığı değişiklikler. Görev eklemez, görev bitirmez. */
export function absorb(s: State, r: Reading, ctx: Context): Change[] {
  const d = new Draft(s);
  const roots = rootsOf(r.server, [...r.issues, ...r.linked, ...r.merges].map((x) => ({ url: x.web_url, project: pathOf(x) })));
  const keysOf = (i: RawIssue) => sitesOf(roots, pathOf(i)).map((site) => `${site}#${i.iid}`);
  const opened = new Map(r.issues.map((i) => [`${pathOf(i)}#${i.iid}`, i]));
  const known = new Map([...r.linked, ...r.issues].flatMap((i) => keysOf(i).map((key) => [key, i])));
  const linked = Object.values(s.tasks).filter((t): t is Task & { link: IssueLink } => !!t.link);

  const ask = (t: Task, cause: string, reason: string) => {
    const id = `gl:bitti:${t.id}:${cause}`;
    if (d.get('suggestions', id) || d.all('suggestions').some((x) => x.kind === 'done' && x.taskId === t.id && x.state === 'open')) return;
    d.put('suggestions', {
      id, kind: 'done', source: 'gitlab', projectId: t.projectId, taskId: t.id, title: t.title, reason, due: null, link: null, steps: [], state: 'open', createdAt: ctx.now,
    });
  };
  for (const t of linked) {
    const issue = known.get(linkKey(t.link));
    if (issue) {
      const link = toLink(issue);
      d.put('tasks', { ...(!t.doneAt && followsIssue(t) && t.due !== link.due ? withDue(t, link.due, ctx.today) : t), link });
      if (issue.state === 'closed' && !t.doneAt) ask(t, `kapandi:${issue.closed_at ?? ''}`, 'GitLab’da kapatıldı');
      else for (const x of d.all('suggestions')) if (x.state === 'open' && x.id.startsWith(`gl:bitti:${t.id}:kapandi:`)) d.remove('suggestions', x.id);
    }
    if (t.doneAt) continue;
    const merge = r.merges.find((m) => m.merged_at && Date.parse(m.merged_at) > t.createdAt && mentions(m, t.link, roots));
    if (merge) ask(t, `mr:${merge.id}`, 'GitLab’da birleştirildi');
  }

  const headings = Object.values(s.sections).filter((x) => x.link);
  for (const x of headings) {
    const issue = known.get(linkKey(x.link!));
    if (issue) d.patch('sections', x.id, { link: toLink(issue) });
  }

  const taken = new Set([...linked, ...headings].map((x) => linkKey(x.link!)));
  for (const [name, issue] of opened) {
    // Önerinin kimliğinde sunucu yazmaz. Başka sunucudan kalan satır bu işin geçmişi sayılmaz.
    const id = `gl:is:${name}`, keys = keysOf(issue), row = s.suggestions[id], old = row?.link && keys.includes(linkKey(row.link)) ? row : undefined;
    if (keys.some((key) => taken.has(key)) || (old && old.state !== 'open')) continue;
    d.put('suggestions', suggest(s, issue, id, old, ctx));
  }
  // Kapanan, başkasına geçen ve öteki projeden kalan öneri düşer. Ne olduğu anlaşılamayan durur, geçildiyse geçilmiş kalır.
  const here = sitesOf(homeRoots(s, r.server), r.project), unsure = new Set(r.unsure);
  for (const x of Object.values(s.suggestions)) {
    if (isOffer(x) && !opened.has(x.id.slice(6)) && !(unsure.has(x.link.iid) && here.includes(siteOf(x.link.url)))) d.remove('suggestions', x.id);
  }

  // Kullanıcının elle yazdığı işin kendisinin de başlığının da bağı yoksa ve tek bir iş uyuyorsa ikincisi önerilmez, görev ona bağlanır. Birkaç iş uyuyorsa kullanıcı seçer.
  for (const { task, issues: [only, ...others] } of rivalsOf(d.all('tasks').filter((t) => !issueOf(t, s.sections)), d.all('suggestions'), s.sections)) {
    if (!only || others.length || !d.get('suggestions', only.id) || !opened.has(only.id.slice(6))) continue;
    d.put('tasks', linkedTo(task, only.link, ctx.today));
    d.remove('suggestions', only.id);
  }

  recordMoves(s, d, r);
  return d.changes();
}

function suggest(s: State, issue: RawIssue, id: Id, old: Suggestion | undefined, ctx: Context): Suggestion {
  const { project, title } = placeIssue(Object.values(s.projects), issue.title, issue.labels), steps = stepsFrom(issue.description, ctx);
  return {
    id, kind: 'task', source: 'gitlab', projectId: project?.id ?? null, taskId: null, title,
    reason: [`#${issue.iid}`, issue.milestone?.title].filter(Boolean).join(' · '), due: issueDue(issue), link: toLink(issue),
    // Adımlar aynıysa eski kimlikleriyle kalır, böylece her okumada yeniden yazılmaz.
    steps: old && same(outline(old.steps), outline(steps)) ? old.steps : steps, state: 'open', createdAt: timeOf(issue.created_at) || (old?.createdAt ?? ctx.now),
  };
}

/** Projenin son gönderimi ve son birleştirmesi. Kullanıcının yazdığı cümlenin yerine geçmez. */
function recordMoves(s: State, d: Draft, r: Reading) {
  const keep = (kind: 'push' | 'merge', projectId: Id, text: string, url: string | null, at: number) => {
    const row: Activity = { id: `gl:${kind}:${projectId}`, projectId, kind, text: clean(text, 120), url, at };
    if (at >= (d.get('activities', row.id)?.at ?? 0)) d.put('activities', row);
  };
  const projects = Object.values(s.projects);
  const real = r.pushes.filter((p) => p.push_data.commit_count > 0 && p.push_data.commit_title && Date.parse(p.created_at));
  for (const [projectId, list] of Map.groupBy(real, (p) => findProject(projects, [p.path])?.id)) {
    if (!projectId) continue;
    const at = (p: RawPush) => Date.parse(p.created_at), last = list.reduce((a, b) => (at(b) > at(a) ? b : a));
    const count = list.filter((p) => dayAt(at(p)) === dayAt(at(last))).reduce((n, p) => n + p.push_data.commit_count, 0);
    keep('push', projectId, `${count > 1 ? `${count} commit` : 'Gönderim'} → ${last.push_data.commit_title}`, null, at(last));
  }
  for (const m of r.merges) {
    const projectId = findProject(projects, [pathOf(m)])?.id;
    if (projectId && m.merged_at) keep('merge', projectId, `Birleştirildi → ${m.title}`, m.web_url, Date.parse(m.merged_at));
  }
}

/** Bağlantı kapatılınca öneriler ve hareketler silinir. Görevler ve bağlantıları kalır. */
export function forget(s: State, source: Suggestion['source']): Change[] {
  const d = new Draft(s), kinds: Activity['kind'][] = source === 'gitlab' ? ['push', 'merge', 'issue'] : ['ai', 'day'];
  for (const x of Object.values(s.suggestions)) if (x.source === source) d.remove('suggestions', x.id);
  for (const x of Object.values(s.activities)) if (kinds.includes(x.kind)) d.remove('activities', x.id);
  return d.changes();
}

/** Tarayıcıdan kopyalanan herhangi bir GitLab adresinden sunucuyu ve projeyi ayırır. */
export function parseAddress(text: string): { url: string; project: string | null } | null {
  const typed = text.trim();
  if (!typed) return null;
  const u = URL.parse(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
  if (!u || !['http:', 'https:'].includes(u.protocol)) return null;
  const page = u.pathname.includes('/-/'), path = decodeURIComponent(u.pathname.split('/-/')[0]!).replace(/^\/+|\/+$/g, '');
  // Tek parçalı yol, GitLab’ın alt klasörde kurulu olduğunu gösterir.
  if (page || path.includes('/')) return { url: u.origin, project: path };
  return { url: u.origin + (path && `/${path}`), project: null };
}
