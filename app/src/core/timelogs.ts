// GitLab’a yazılmış sürelerin Çalışma Günlüğü’ne alınması. Ağa çıkmaz, kayıt değiştirmez: okunan süreleri iş iş, gün gün toplar ve
// günlükle karşılaştırır; kullanıcının seçtiklerini `work.import` yazar. İşin toplam süresi kişinin süresi sayılmaz, giriş, çıkış ve mola uydurulmaz.
import { addDays, dateOf, dayAt, diffDays, isDay, monthDays, type Day } from './dates.ts';
import { placeIssue, siteOf } from './gitlab.ts';
import { bareIssue, isSolid, rank, type PoolIssue } from './match.ts';
import type { Id, State, WorkEntry, WorkLink, WorkSource } from './model.ts';
import { clean, fold } from './text.ts';
import { DAY_MINUTES, joinNotes, WORK_NOTE_MAX } from './work.ts';

/** GitLab’daki tek süre kaydı. Süresi saniyedir, düzeltmelerde eksidir. */
export interface RawTime {
  id: number; at: string; seconds: number; username: string;
  /** Süreyi yazarken eklenen açıklama. */
  summary: string;
  issue: { iid: number; title: string; url: string; labels: string[] } | null;
  /** Birleştirme isteğine yazılmış. */
  merge: boolean;
}
/** Sunucunun yanıtı. `unread`, içeriği gelmeyen satırlar; `total`, sunucunun saydığı bütün satırlardır, saymıyorsa null. */
export interface TimesAnswer { times: RawTime[]; unread: number; total: number | null }

/** Bir işe bir günde yazılan süre, düzeltmeleri düşülmüş. Hepsi geri alındıysa dakikası sıfırdır. */
export interface TimeDay { key: string; day: Day; minutes: number; title: string; note: string; link: WorkLink; labels: string[]; ids: number[] }
export interface TimesReading {
  /** Kayıt numaralarının geçerli olduğu sunucu. */
  site: string;
  user: string; project: string; from: Day; to: Day;
  /** En yeni gün önce. */
  days: TimeDay[];
  /** Alınmayan satırlar: birleştirme isteğine, başka projedeki işe ya da başkasına yazılanlar, içeriği okunamayanlar. */
  merges: number; outside: number; unread: number;
  /** Sunucuda duran ama bu anahtara gösterilmeyenler. Sunucu saymıyorsa null. */
  hidden: number | null;
  /** Karşılığı bu aralıkta bulunmayan eksi düzeltme, dakika. */
  left: number;
}

/** Son iki ay: 25 Aralık’ta 25 Ekim’den bugüne. O ayda o gün yoksa ayın son gününden. */
export function timesSpan(today: Day): [from: Day, to: Day] {
  const [first, last] = monthDays(today, -2), day = addDays(first, dateOf(today) - 1);
  return [day < last ? day : last, today];
}
/** Çalışılan gün. `/spend 2h 2026-12-20` gibi günüyle yazılan süre sunucunun gece yarısını taşır, orada yazan gün geçerlidir. Öbürleri bu bilgisayarın gününe düşer. */
export function dayOfTime(at: string): Day | null {
  const [, day, time] = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.exec(at) ?? [], ms = Date.parse(at);
  if (!isDay(day) || Number.isNaN(ms)) return null;
  return time === '00:00:00' ? day : dayAt(ms);
}
/** Sunucunun adı kullanıcının yazdığından farklı olabilir, projenin yolu olamaz. */
function isIn(url: string, server: string, project: string) {
  const path = (site: string) => (site.includes('/') ? site.slice(site.indexOf('/')) : '');
  return path(siteOf(url)) === `${path(siteOf(server))}/${project.toLowerCase()}`;
}
/** Aynı açıklama bir kez yazılır. Sığmayan hiç alınmaz, yarım cümle kalmaz. */
function noteOf(logs: RawTime[]) {
  const kept: string[] = [];
  for (const { summary } of logs) if (joinNotes(...kept, summary).length <= WORK_NOTE_MAX) kept.push(summary);
  return joinNotes(...kept);
}

interface Bucket { seconds: number; logs: RawTime[] }
/**
 * Okunan süreleri iş ve güne göre toplar. Kullanıcı, proje ve gün burada bir kez daha denetlenir, sunucunun süzgecine güvenilmez.
 * Eksi düzeltme önce kendi gününden, sonra en yakın önceki günlerden, en son ileri tarihli olanlardan düşülür. Ondan sonra yazılan süreye dokunmaz.
 */
export function gatherTimes({ times, unread, total }: TimesAnswer, place: { server: string; project: string; user: string; from: Day; to: Day }): TimesReading {
  const { server, project, user, from, to } = place, issues = new Map<number, { issue: NonNullable<RawTime['issue']>; days: Map<Day, Bucket> }>();
  let merges = 0, outside = 0, over = 0, blank = unread;
  for (const t of [...new Map(times.map((x) => [x.id, x])).values()].sort((a, b) => a.id - b.id)) {
    const day = dayOfTime(t.at), { issue, seconds } = t;
    if (day && (day < from || day > to || !seconds)) continue;
    if (!day || (!issue && !t.merge)) blank++;
    else if (fold(t.username) !== fold(user) || (issue && !isIn(issue.url, server, project))) outside++;
    else if (!issue) merges++;
    else {
      const days = issues.get(issue.iid)?.days ?? new Map<Day, Bucket>();
      issues.set(issue.iid, { issue, days });
      if (seconds > 0) {
        const b = days.get(day) ?? { seconds: 0, logs: [] };
        days.set(day, { seconds: b.seconds + seconds, logs: [...b.logs, t] });
        continue;
      }
      let rest = -seconds;
      for (const d of [...days.keys()].sort((a, b) => Number(a > day) - Number(b > day) || Math.abs(diffDays(a, day)) - Math.abs(diffDays(b, day)))) {
        const b = days.get(d)!, cut = Math.min(b.seconds, rest);
        b.seconds -= cut;
        rest -= cut;
      }
      over += rest;
    }
  }
  const days = [...issues.values()].flatMap(({ issue, days }) => [...days].map(([day, { seconds, logs }]): TimeDay => ({
    key: `${issue.iid}/${day}`, day, minutes: seconds ? Math.max(1, Math.round(seconds / 60)) : 0, title: clean(issue.title, 200) || `#${issue.iid}`, note: noteOf(logs),
    link: { project, iid: issue.iid, url: issue.url }, labels: issue.labels, ids: logs.map((t) => t.id),
  }))).sort((a, b) => b.day.localeCompare(a.day) || a.ids[0]! - b.ids[0]!);
  return {
    site: siteOf(server), user, project, from, to, days, merges, outside, unread: blank, left: Math.round(over / 60),
    hidden: total === null ? null : Math.max(0, total - times.length - unread),
  };
}

// Günlükle karşılaştırma

/** Günlükte yok, elle yazılmış benzeri var, alındıktan sonra GitLab’da süresi değişmiş, bir güne sığmıyor. */
export type TimeKind = 'new' | 'similar' | 'changed' | 'long';
export interface TimeRow extends TimeDay {
  kind: TimeKind; projectId: Id | null;
  /** Benzeyen satırlar ya da daha önce alınmış olan. */
  entries: WorkEntry[];
  /** Kullanıcı dokunmadan önce seçili mi? Benzeri olan ve kullanıcının süresini değiştirdiği satır seçili gelmez. */
  on: boolean;
}
export interface TimesTable {
  rows: TimeRow[];
  /** Zaten alınmış ve değişmemiş olanların sayısı. */
  same: number;
  /** Daha önce alınmış, GitLab’da artık görünmeyen satırlar. Günlükte dururlar. */
  gone: WorkEntry[];
}
/** Süreyi GitLab’a birkaç gün sonra girenin satırı başka bir günde durur. Benzerlik en çok bu kadar gün uzakta aranır. */
const NEAR_DAYS = 14;
const apart = (a: Day, b: Day) => Math.abs(diffDays(a, b));

export function timesTable(s: State, { site, project, from, to, days }: TimesReading): TimesTable {
  const projects = Object.values(s.projects), all = Object.values(s.workEntries), held = all.filter((e) => e.source?.site === site);
  const places = new Map(days.map((t) => [t.link.iid, placeIssue(projects, t.title, t.labels)])), projectOf = (t: TimeDay) => places.get(t.link.iid)?.project?.id ?? null;
  const owner = new Map(held.flatMap((e) => e.source!.ids.map((id) => [id, e] as const))), parts = new Map<WorkEntry, TimeDay[]>(), fresh: TimeDay[] = [];
  for (const t of days) {
    const owners = new Set(t.ids.map((id) => owner.get(id)).filter((e) => e !== undefined));
    if (!owners.size) fresh.push(t);
    // Bir gün iki satıra bölünmüşse hangisinin değiştiği bilinemez, ikisi de olduğu gibi kalır.
    for (const e of owners) parts.set(e, [...(parts.get(e) ?? []), ...(owners.size > 1 ? [] : [t])]);
  }
  const rowOf = (t: TimeDay, kind: TimeKind, entries: WorkEntry[], on: boolean): TimeRow => ({ ...t, title: places.get(t.link.iid)!.title, kind, entries, on, projectId: projectOf(t) });

  const rows: TimeRow[] = [], gone: WorkEntry[] = [];
  let same = 0;
  for (const e of held) {
    const { ids, minutes: was, day } = e.source!, mine = parts.get(e) ?? [], now = mine.reduce((n, t) => n + t.minutes, 0), read = new Set(mine.flatMap((t) => t.ids));
    if (!mine.length || !now) {
      if (parts.has(e) && !mine.length) same++;
      else if (day >= from && day <= to && e.link?.project.toLowerCase() === project.toLowerCase()) gone.push(e);
    } else if (!ids.every((id) => read.has(id)) || (now === was && read.size === ids.length)) same++;
    else rows.push(rowOf({ ...mine[0]!, minutes: now, ids: [...read] }, now > DAY_MINUTES ? 'long' : 'changed', [e], now <= DAY_MINUTES && e.minutes === was));
  }

  // Benzeri: önce aynı gün, sonra yakın günlerde aynı iş. Numarası bilinen satır başka bir süreye benzetilmez; GitLab’da görünmeyen ise yeni numarayla gelmiş olabilir.
  const others = all.filter((e) => !held.includes(e) || gone.includes(e));
  // Sunucu kendine kullanıcının yazdığından farklı bir ad verebilir, elle yazılan numara o adı taşımaz.
  const sites = new Set([`${site}/${project.toLowerCase()}`, ...days.map((t) => siteOf(t.link.url))]);
  /** Satırın işi. Kendisinde yazmıyorsa görevinin ya da başlığının işidir. */
  const links = new Map(others.map((e) => { const t = s.tasks[e.taskId ?? '']; return [e, e.link ?? t?.link ?? s.sections[t?.sectionId ?? '']?.link ?? null] as const; }));
  const isOf = (link: WorkLink, t: TimeDay) => link.iid === t.link.iid && sites.has(siteOf(link.url));
  const likeness = (t: TimeDay, e: WorkEntry) => {
    const issue: PoolIssue = { ...bareIssue(t.link, 'assigned'), title: t.title, labels: t.labels, projectId: projectOf(t) };
    return rank(e.title, { scope: '', issues: [issue], at: null }, { projects, projectId: e.projectId, prefs: [], closed: true })[0];
  };
  /** Aynı gün: aynı iş, adı benzeyen ya da başka projede olmadığı hâlde süresi aynı olan satır. */
  const isTwin = (t: TimeDay, e: WorkEntry) => {
    const link = links.get(e), other = !!e.projectId && !!projectOf(t) && e.projectId !== projectOf(t);
    return link ? isOf(link, t) : (!other && e.minutes === t.minutes) || !!likeness(t, e)?.near;
  };
  /** Başka bir gün: aynı iş ya da adı güçlü biçimde benzeyen, süresi aynı satır. */
  const isLate = (t: TimeDay, e: WorkEntry) => {
    const link = links.get(e), like = link || e.minutes !== t.minutes ? undefined : likeness(t, e);
    return link ? isOf(link, t) : !!like && isSolid(like);
  };
  const byDay = Map.groupBy(others, (e) => e.day), offered = fresh.filter((t) => t.minutes);
  const twins = new Map(offered.map((t) => [t, (byDay.get(t.day) ?? []).filter((e) => isTwin(t, e))])), paired = new Set([...twins.values()].flat());
  for (const t of offered) {
    if (twins.get(t)!.length) continue;
    const near = others.filter((e) => !paired.has(e) && apart(e.day, t.day) <= NEAR_DAYS && isLate(t, e));
    twins.set(t, near.sort((a, b) => apart(a.day, t.day) - apart(b.day, t.day)).slice(0, 3));
  }
  for (const t of offered) {
    const like = twins.get(t)!;
    rows.push(rowOf(t, t.minutes > DAY_MINUTES ? 'long' : like.length ? 'similar' : 'new', like, t.minutes <= DAY_MINUTES && !like.length));
  }
  return { rows: rows.sort((a, b) => b.day.localeCompare(a.day) || a.ids[0]! - b.ids[0]!), same, gone };
}

/** Kullanıcının ekranda gördüğü ve seçtiği satır. */
export type TimePick = Pick<TimeRow, 'key' | 'kind' | 'minutes'>;
/** Günlüğe yazılacak satır. `id`, süresi yenilenecek olandır; yeni satırda null. */
export interface WorkImport { id: Id | null; day: Day; title: string; minutes: number; note: string; link: WorkLink; projectId: Id | null; source: WorkSource }
/** Seçilenler, tablonun şimdiki hâlinden. Günlük bu arada değiştiyse ve satır artık başka türdeyse null: görülmeyen bir şey yazılmaz. */
export function importsOf({ rows }: TimesTable, site: string, picks: readonly TimePick[]): WorkImport[] | null {
  const out: WorkImport[] = [];
  for (const pick of picks) {
    const r = rows.find((x) => x.key === pick.key);
    if (!r || r.kind !== pick.kind || r.minutes !== pick.minutes || r.kind === 'long') return null;
    const { day, title, minutes, note, link, projectId, ids } = r;
    out.push({ id: r.kind === 'changed' ? r.entries[0]!.id : null, day, title, minutes, note, link, projectId, source: { site, ids, day, minutes } });
  }
  // Günün satırları GitLab’a girildikleri sırayla durur.
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.source.ids[0]! - b.source.ids[0]!);
}
