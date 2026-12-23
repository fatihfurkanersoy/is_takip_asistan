import { clock, fmtSpan } from '../../core/dates.ts';
import { knownIssues, parseIssue, sameIssue, workIssues } from '../../core/gitlab.ts';
import type { IssueLink, Meeting, Repeat, WorkLink } from '../../core/model.ts';
import { a } from './app.svelte.ts';
export const REPEATS: [Repeat | '', string][] = [
  ['', 'Tekrarlanmaz'], ['weekdays', 'Hafta içi her gün'], ['weekly', 'Her hafta'], ['biweekly', 'İki haftada bir'], ['monthly', 'Her ay'],
];
export const repeatName = (r: Repeat | null) => REPEATS.find(([id]) => id === r)?.[1] ?? '';
/** Toplantı kutusunun ekran okuyucuya söylenen adı. */
export const spoken = (m: Pick<Meeting, 'start' | 'title' | 'place'>) => `${clock(m.start)} ${m.title}${m.place ? `, ${m.place}` : ''}`;
const SPANS = [15, 30, 45, 60, 90, 120, 180];
/** Hazır süreler. Farklı bir süre yazıldıysa o da listede yer alır. */
export const spans = (current: number) =>
  [...new Set([...SPANS, current])].sort((x, y) => x - y).map((n) => [n, fmtSpan(n)] as const);

/** Yazılan “#31”in ya da yapıştırılan adresin GitLab işi. */
export function readIssue(text: string): IssueLink | null {
  const { on, url, project } = a.settings.gitlab;
  return parseIssue(text, a.state, on ? { url, project: project || null } : null);
}
export const ISSUE_HELP = 'İşin adresini ya da numarasını yaz, örneğin #31.';
/** İşin GitLab’daki adı biliniyorsa numarasının yanında yazar. */
export const offerOf = (link: WorkLink | null) => (link ? knownIssues(a.state).find((x) => sameIssue(x.link, link)) : undefined);
export const issueName = (link: WorkLink) => [`#${link.iid}`, offerOf(link)?.title].filter(Boolean).join(' ');
/** Yazarken önerilen işler. Aynı numara iki projede varsa adresiyle yazılır. `used` göreve bağlanmış işleri de katar. */
export function issueOptions(used = false): string[] {
  const all = used ? workIssues(a.state) : knownIssues(a.state).map((x) => ({ link: x.link!, title: x.title }));
  const twice = (l: IssueLink) => all.some((x) => x.link.iid === l.iid && !sameIssue(x.link, l));
  return all.slice(0, 200).map(({ link, title }) => (twice(link) ? link.url : `#${link.iid} ${title}`));
}
