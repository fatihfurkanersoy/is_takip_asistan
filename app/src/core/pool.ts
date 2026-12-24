// Günlükteki aramanın baktığı işler: kayıtlar, kişisel okuma, ekip okuması ve sınırlı ek okuma birleşir.
// Aynı iş için en yeni bilgi geçerlidir. Buradan kayıtlara, önerilere ya da ekibin önbelleğine bilgi dönmez.
import { knownIssues, projectOfIssue, type RawIssue } from './gitlab.ts';
import type { Pool, PoolIssue, Tie } from './match.ts';
import type { IssueLink, State, WorkLink } from './model.ts';
import { isActive, mentionsIn, namesOf, type RawPerson, type RawTeamIssue, type Team } from './team.ts';
import { clean, fold } from './text.ts';

export interface Sources {
  state: State;
  /** Bağlı GitLab projesi. Bağlantı kapalıysa null. */
  home: { url: string; project: string } | null;
  /** Kayıtlardaki önerilerin okunduğu an ve okuyan hesap. */
  at: number | null; me: number | null;
  /** Bana atanmış açık işlerin tamamı ile görevlerime bağlı olanlar. */
  personal: { at: number; issues: RawIssue[]; linked: RawIssue[] } | null;
  /** Projenin bütün açık işleri. */
  team: Team | null;
  /** En son değişen işlerin tek sayfası, kapalılar da içinde. Projenin tam listesi sayılmaz. */
  recent: { at: number; issues: RawTeamIssue[]; me: RawPerson | null } | null;
}
export interface FullPool extends Pool {
  /** Bağlı proje dışındaki, yalnız elle seçilebilen işler. Modele gitmez. */
  others: PoolIssue[];
  /** Bu proje için en az bir okuma var. Hiçbir şey okunmadıysa “uygun iş yok” denemez. */
  known: boolean;
}
type Found = PoolIssue & { mine: boolean; named: boolean; linked: boolean };

const timeOf = (iso: string | null) => Date.parse(iso ?? '') || 0;
const siteOf = (link: WorkLink) => link.url.split('/-/')[0]!.toLowerCase();
const isOpen = (i: Pick<RawTeamIssue, 'state' | 'description'>) => isActive(i as RawTeamIssue);

export function buildPool({ state, home, at, me, personal, team, recent }: Sources): FullPool {
  const found = new Map<string, Found>(), projects = Object.values(state.projects), site = home && `${home.url}/${home.project}`;
  const placeOf = (title: string, labels: string[]) => projectOfIssue(projects, title, labels)?.id ?? null;
  const here = (iid: number): WorkLink => ({ project: home!.project, iid, url: `${site}/-/issues/${iid}` });
  const isHere = (i: PoolIssue) => !!site && siteOf(i.link) === site.toLowerCase();
  const get = (link: WorkLink) => found.get(`${siteOf(link)}#${link.iid}`);
  /** Yeni bilgi, eskisinin yerine geçer. Bilinmeyen alan eskisinden kalır. */
  const put = (link: WorkLink, news: Partial<Omit<Found, 'link' | 'iid'>>) => {
    const blank = { title: '', labels: [], tie: 'team' as Tie, people: [], done: false, at: 0, projectId: null, mine: false, named: false, linked: false }, old = get(link);
    found.set(`${siteOf(link)}#${link.iid}`, { ...(old ?? blank), ...news, iid: link.iid, link: old?.link ?? { project: link.project, iid: link.iid, url: link.url } });
  };
  /** Kişisel okuma bana atanmış açık işlerin tamamını verir: önceden benim olup artık gelmeyen iş kapanmış ya da başkasına geçmiştir. */
  const settleMine = (still: (i: Found) => boolean) => { for (const i of found.values()) if (i.mine && isHere(i) && !still(i)) Object.assign(i, { mine: false, done: true }); };

  // Okumalar eskiden yeniye işlenir. Kayıtlar da son kişisel okumanın sonucudur, daha yeni bir ekip okumasını ezmez.
  const readings: { at: number; apply: () => void }[] = [{ at: at ?? 0, apply() {
    const offers = knownIssues(state), ties = [...Object.values(state.sections), ...Object.values(state.tasks)].filter((x): x is typeof x & { link: IssueLink } => !!x.link);
    const kept = new Set([...offers, ...ties].map(({ link }) => `${siteOf(link!)}#${link!.iid}`));
    if (at !== null) settleMine((i) => kept.has(`${siteOf(i.link)}#${i.iid}`));
    // Önerilenler bana atanmıştır. Adlarının önündeki ürün atılmış olabilir, bilinen tam başlık durur.
    for (const { link, title, projectId } of offers) {
      const full = get(link!)?.title ?? '';
      put(link!, { title: fold(full).endsWith(fold(title)) ? full : title, mine: true, at: link!.at ?? 0, projectId, done: link!.state === 'closed' });
    }
    // Görev ve başlıktaki bağı kullanıcı kurmuştur.
    for (const { link, title, projectId } of ties) {
      const old = get(link);
      put(link, { ...(!old && { title, done: link.state === 'closed', at: link.at ?? 0 }), linked: true, projectId: projectId ?? old?.projectId ?? null });
    }
  } }];
  if (home && team) {
    const people = new Map(team.people.map((p) => [p.id, { username: p.username, name: p.name }]));
    readings.push({ at: team.at, apply() {
      const seen = new Set(team.issues.map((i) => i.iid));
      for (const i of team.issues) {
        put(here(i.iid), {
          title: i.title, labels: i.labels, done: false, mine: team.me !== null && i.assigned.includes(team.me), named: team.me !== null && i.mentioned.includes(team.me),
          people: i.assigned.flatMap((id) => people.get(id) ?? []),
        });
      }
      // Tam listede artık olmayan iş kapanmış ya da tamamlanmıştır.
      for (const i of found.values()) if (isHere(i) && !seen.has(i.iid)) i.done = true;
    } });
  }
  if (home && personal) {
    const named = (i: RawIssue) => ({ title: clean(i.title, 300), labels: i.labels, done: !isOpen(i), at: timeOf(i.updated_at) });
    readings.push({ at: personal.at, apply() {
      const seen = new Set(personal.issues.map((i) => i.iid));
      settleMine((i) => seen.has(i.iid));
      for (const i of personal.linked) if (i.web_url) put({ project: i.web_url.split('/-/')[0]!.slice(home.url.length + 1), iid: i.iid, url: i.web_url }, named(i));
      for (const i of personal.issues) put(here(i.iid), { ...named(i), mine: true });
    } });
  }
  if (home && recent) {
    const names = namesOf([...(recent.me ? [recent.me] : []), ...(team?.people ?? [])]);
    // Kısmi bilgidir: sayfada olmayan işe dokunulmaz.
    readings.push({ at: recent.at, apply() {
      for (const i of recent.issues) {
        const mine = recent.me !== null && i.assignees.some((p) => p.id === recent.me!.id);
        put(here(i.iid), {
          title: clean(i.title, 300), labels: i.labels, done: !isOpen(i), at: timeOf(i.updated_at), mine, people: i.assignees.map(({ username, name }) => ({ username, name })),
          named: recent.me !== null && [i.title, i.description].some((t) => mentionsIn(t, names).includes(recent.me!.id)),
        });
      }
    } });
  }
  for (const r of readings.sort((a, b) => a.at - b.at)) r.apply();

  const all = [...found.values()].map(({ mine, named, linked, ...i }): PoolIssue => ({
    ...i, tie: mine ? 'assigned' : named ? 'mentioned' : linked ? 'linked' : 'team', projectId: i.projectId ?? placeOf(i.title, i.labels),
  })).sort((a, b) => b.at - a.at || b.iid - a.iid);
  const user = recent?.me?.id ?? team?.me ?? me;
  return {
    scope: site ? `${site}#${user ?? '?'}` : 'yerel', issues: all.filter(isHere), others: all.filter((i) => !isHere(i)),
    at: home ? Math.max(team?.at ?? 0, recent?.at ?? 0) || null : null, known: !!home && (at !== null || !!personal || !!team || !!recent),
  };
}
