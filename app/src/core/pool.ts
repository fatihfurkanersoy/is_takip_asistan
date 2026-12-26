// Çalışmaya uyan işin arandığı havuz: kayıtlar, kişisel okuma, ekip okuması ve havuzun kendi sınırlı okumaları birleşir.
// Aynı iş için en yeni bilgi geçerlidir. Buradan kayıtlara, önerilere ya da ekibin önbelleğine bilgi dönmez.
import { isDay, type Day } from './dates.ts';
import { knownIssues, linkKey, pathOf, projectOfIssue, siteOf, type RawIssue } from './gitlab.ts';
import { normalText, type Done, type Pool, type PoolIssue, type Tie } from './match.ts';
import type { IssueLink, State, WorkLink } from './model.ts';
import { donePercent, mentionsIn, type Names, type RawPerson, type RawTeamIssue, type Team } from './team.ts';
import { clean, fold } from './text.ts';

/** Okunan işin aramaya yeten özeti. Açıklaması okunurken değerlendirilir, bellekte tutulmaz. */
export interface SeenIssue extends Pick<PoolIssue, 'iid' | 'title' | 'labels' | 'people' | 'due' | 'at'> {
  done: Exclude<Done, 'gone'> | null;
  mine: boolean; named: boolean;
}
const timeOf = (iso: string | null) => Date.parse(iso ?? '') || 0;
const dayOf = (x: string | null | undefined): Day | null => (x && isDay(x) ? x : null);
/** Kapatılmış iş ile GitLab’da açık duran ama açıklamasında %100 yazan iş ayrı söylenir. */
const doneOf = (i: { state: string; description: string | null }): SeenIssue['done'] => (i.state !== 'opened' ? 'closed' : donePercent(i.description) === 100 ? 'finished' : null);
export const seenIssue = (i: RawTeamIssue, me: RawPerson | null, names: Names): SeenIssue => ({
  iid: i.iid, title: clean(i.title, 300), labels: i.labels, done: doneOf(i), at: timeOf(i.updated_at), due: dayOf(i.due_date),
  people: i.assignees.map(({ username, name }) => ({ username, name })), mine: me !== null && i.assignees.some((p) => p.id === me.id),
  named: me !== null && [i.title, i.description].some((t) => mentionsIn(t, names).includes(me.id)),
});

export interface Sources {
  state: State;
  /** Bağlı GitLab projesi. Bağlantı kapalıysa null. */
  home: { url: string; project: string } | null;
  /** Kayıtlardaki önerilerin okunduğu an ve okuyan hesap. `whole`, o okumanın bana atanmış işlerin tamamını gördüğünü söyler. */
  at: number | null; me: number | null; whole: boolean;
  /** Aynı okumada son tarihi işin kendisinden gelenler (kayıttaki tarih milestone’un da olabilir) ile %100 tamamlanmış olanlar. */
  dated: readonly number[]; ended: readonly number[];
  /** O okumanın gördüğü işler: bana atanmış olanlar ile görevlerime bağlı olanlar. */
  personal: { at: number; issues: RawIssue[]; linked: RawIssue[] } | null;
  /** Ekip okuması: projenin bütün açık işleri, yanında %100 tamamlananlar ve son tam okumadan sonra kapananlar. */
  team: Team | null; finished: SeenIssue[];
  /** Havuzun kendi okuması: projenin açık işleri, en son değişen önce. `whole` değilse liste yarımdır. */
  listed: { at: number; whole: boolean; issues: SeenIssue[] } | null;
  /** Tek sayfalık okumalar: son değişenler (`latest`) ya da kullanıcının istediği arama. Kapalılar da içindedir, sayfada olmayan iş bir şey söylemez. */
  pages: { at: number; latest: boolean; issues: SeenIssue[] }[];
  /** Havuzun kendi okuması: son kapananlar. Açık listenin güncel olduğunu söylemez. */
  closed: { at: number; issues: SeenIssue[] } | null;
}
export interface FullPool extends Pool {
  /** Bağlı proje dışındaki, yalnız elle seçilebilen işler. Modele gitmez. */
  others: PoolIssue[];
  /** Bu proje için en az bir okuma var. Hiçbir şey okunmadıysa “uygun iş yok” denemez. */
  known: boolean;
  /** Projenin ne kadarı okundu? `part`: benim ve son değişen işler. */
  read: 'none' | 'part' | 'project';
}
type Found = PoolIssue & { mine: boolean; named: boolean; linked: boolean };

export function buildPool({ state, home, at, me, whole, dated, ended, personal, team, finished, listed, pages, closed }: Sources): FullPool {
  const found = new Map<string, Found>(), projects = Object.values(state.projects), site = home && `${home.url}/${home.project}`;
  const placeOf = (title: string, labels: string[]) => projectOfIssue(projects, title, labels)?.id ?? null;
  const here = (iid: number): WorkLink => ({ project: home!.project, iid, url: `${site}/-/issues/${iid}` });
  const isHere = (i: Pick<PoolIssue, 'link'>) => !!site && siteOf(i.link.url) === siteOf(site);
  const get = (link: WorkLink) => found.get(linkKey(link));
  /** Yeni bilgi, eskisinin yerine geçer. Bilinmeyen alan eskisinden kalır. */
  const put = (link: WorkLink, news: Partial<Omit<Found, 'link' | 'iid'>>) => {
    const blank = { title: '', labels: [], tie: 'team' as Tie, people: [], done: null, due: null, at: 0, projectId: null, mine: false, named: false, linked: false }, old = get(link);
    found.set(linkKey(link), { ...(old ?? blank), ...news, iid: link.iid, link: old?.link ?? { project: link.project, iid: link.iid, url: link.url } });
  };
  const putSeen = (seen: SeenIssue[]) => { for (const { iid, ...news } of seen) put(here(iid), news); };
  /** Tam açık listede olmayan iş kapanmış, tamamlanmış ya da taşınmıştır. Hangisi olduğu okunmadıysa yalnız görünmediği bilinir. */
  const settle = (seen: Set<number>) => { for (const i of found.values()) if (isHere(i) && !seen.has(i.iid)) i.done ??= 'gone'; };
  /** Kişisel okuma tamsa, önceden benim olup artık gelmeyen iş kapanmış ya da başkasına geçmiştir. Yarım okumada gelmemesi bir şey söylemez. */
  const settleMine = (still: (i: Found) => boolean) => { if (whole) for (const i of found.values()) if (i.mine && isHere(i) && !still(i)) Object.assign(i, { mine: false, done: i.done ?? 'gone' }); };
  /** Kayıttaki bağlantının söyledikleri. */
  const fromLink = (link: IssueLink): Pick<PoolIssue, 'done' | 'due' | 'at'> => {
    const mine = isHere({ link });
    return { done: link.state === 'closed' ? 'closed' : mine && ended.includes(link.iid) ? 'finished' : null, due: mine && dated.includes(link.iid) ? link.due : null, at: link.at ?? 0 };
  };

  // Okumalar eskiden yeniye işlenir. Kayıtlar da son kişisel okumanın sonucudur, daha yeni bir ekip okumasını ezmez.
  const readings: { at: number; apply: () => void }[] = [{ at: at ?? 0, apply() {
    const offers = knownIssues(state), ties = [...Object.values(state.sections), ...Object.values(state.tasks)].filter((x): x is typeof x & { link: IssueLink } => !!x.link);
    const kept = new Set([...offers, ...ties].map(({ link }) => linkKey(link!)));
    if (at !== null) settleMine((i) => kept.has(linkKey(i.link)));
    // Önerilenler bana atanmıştır. Adlarının önündeki ürün atılmış olabilir, bilinen tam başlık durur.
    for (const { link, title, projectId } of offers) {
      const full = get(link!)?.title ?? '';
      put(link!, { ...fromLink(link!), title: fold(full).endsWith(fold(title)) ? full : title, mine: true, projectId });
    }
    // Görev ve başlıktaki bağı kullanıcı kurmuştur.
    for (const { link, title, projectId } of ties) {
      const old = get(link);
      put(link, { ...(!old && { title, ...fromLink(link) }), linked: true, projectId: projectId ?? old?.projectId ?? null });
    }
  } }];
  if (home && team) {
    const people = new Map(team.people.map((p) => [p.id, { username: p.username, name: p.name }]));
    readings.push({ at: team.at, apply() {
      for (const i of team.issues) {
        put(here(i.iid), {
          title: i.title, labels: i.labels, done: null, due: i.due, mine: team.me !== null && i.assigned.includes(team.me), named: team.me !== null && i.mentioned.includes(team.me),
          people: i.assigned.flatMap((id) => people.get(id) ?? []),
        });
      }
      putSeen(finished);
      settle(new Set([...team.issues, ...finished].map((i) => i.iid)));
    } });
  }
  if (home && personal) {
    const named = (i: RawIssue) => ({ title: clean(i.title, 300), labels: i.labels, done: doneOf(i), due: dayOf(i.due_date), at: timeOf(i.updated_at) });
    readings.push({ at: personal.at, apply() {
      const seen = new Set(personal.issues.map((i) => i.iid));
      settleMine((i) => seen.has(i.iid));
      for (const i of personal.linked) if (i.web_url) put({ project: pathOf(i), iid: i.iid, url: i.web_url }, named(i));
      for (const i of personal.issues) put(here(i.iid), { ...named(i), mine: true });
    } });
  }
  if (home && listed) {
    readings.push({ at: listed.at, apply() {
      putSeen(listed.issues);
      if (listed.whole) settle(new Set(listed.issues.map((i) => i.iid)));
    } });
  }
  if (home) for (const page of closed ? [...pages, closed] : pages) readings.push({ at: page.at, apply: () => putSeen(page.issues) });
  for (const r of readings.sort((a, b) => a.at - b.at)) r.apply();

  const all = [...found.values()].map(({ mine, named, linked, ...i }): PoolIssue => ({
    ...i, tie: mine ? 'assigned' : named ? 'mentioned' : linked ? 'linked' : 'team', projectId: i.projectId ?? placeOf(i.title, i.labels),
  })).sort((a, b) => b.at - a.at || b.iid - a.iid);
  const latest = pages.filter((p) => p.latest).map((p) => p.at), known = !!home && (at !== null || !!personal || !!team || !!listed || latest.length > 0);
  return {
    scope: site ? `${site}#${me ?? team?.me ?? '?'}` : 'yerel', issues: all.filter(isHere), others: all.filter((i) => !isHere(i)),
    at: home ? Math.max(team?.at ?? 0, listed?.at ?? 0, ...latest) || null : null, known, read: !known ? 'none' : team || listed?.whole ? 'project' : 'part',
  };
}

/** Tarayıcıda açılan form: gönderilen başlık, açıldığı an ve o sırada bilinen işler. */
export interface Watched { title: string; since: number; known: ReadonlySet<number> }
/** Bilgisayarın saati sunucununkinden bu kadar ayrılabilir. */
const SKEW = 10 * 60_000;
/**
 * Formla açılan iş hangisi? Önceden bilinmeyen ve başkasının açtığı yazmayan işlerden adı aynı olan,
 * başlık GitLab’da değiştirildiyse kullanıcının formdan sonra açtığı. Kimin açtığı bilinmiyorsa yalnız ada bakılır.
 */
export function openedIssue({ title, since, known }: Watched, me: number | null, newest: readonly { issue: RawTeamIssue; by: number | null }[]): number | null {
  const fresh = newest.filter((x) => !known.has(x.issue.iid) && (me === null || x.by === null || x.by === me)), nameOf = (t: string) => fold(normalText(t));
  const same = fresh.find((x) => title && nameOf(x.issue.title) === nameOf(title)), mine = fresh.filter((x) => me !== null && x.by === me && timeOf(x.issue.created_at) >= since - SKEW);
  return (same ?? mine.sort((a, b) => b.issue.iid - a.issue.iid)[0])?.issue.iid ?? null;
}
