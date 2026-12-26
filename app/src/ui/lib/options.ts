import { clock, fmtSpan } from '../../core/dates.ts';
import { knownIssues, parseIssue, sameIssue, splitTitle } from '../../core/gitlab.ts';
import { normalText, type PoolIssue } from '../../core/match.ts';
import type { IssueLink, Meeting, Repeat, WorkLink } from '../../core/model.ts';
import { fold } from '../../core/text.ts';
import { a } from './app.svelte.ts';
import { api } from './bridge.ts';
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
/** Seçilen işin alana yazılan hâli. Numarası başka projenin işine gidiyorsa adresi yazılır. */
export function asText(i: PoolIssue) {
  const name = `#${i.iid} ${i.title}`.trim(), read = readIssue(name);
  return read && sameIssue(read, i.link) ? name : i.link.url;
}
/** Listeden seçilmeden adı yazılan iş. Adı birebir tutan tek iş varsa odur, baştaki ürün adı yazılmasa da olur. */
export async function issueNamed(text: string): Promise<PoolIssue | null> {
  const same = (x: string) => fold(normalText(x)) === fold(normalText(text));
  const { issues } = await api.findIssues(text, 'local').catch(() => ({ issues: [] as PoolIssue[] })), found = issues.filter((i) => i.title && (same(i.title) || same(splitTitle(i.title).rest)));
  return found.length === 1 ? found[0]! : null;
}
