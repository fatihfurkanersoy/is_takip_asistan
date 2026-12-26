// GitLab’dan okunan süre kayıtları. Kullanıcı, proje ve gün burada bir kez daha denetlenir, sunucunun süzgecine güvenilmez.
// Kayıtlar toplanmaz: her birinin numarası, günü, saniyesi ve açıklaması durur. Günlükle karşılaştırmak time-sync.ts’in işidir.
import { addDays, dateOf, dayAt, instant, isDay, monthDays, type Day } from './dates.ts';
import { siteOf } from './gitlab.ts';
import type { TimeLog } from './model.ts';
import { clean, fold } from './text.ts';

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
/** Kimin, hangi projede, hangi günlerdeki süreleri? */
export interface TimesPlace { server: string; project: string; user: string; from: Day; to: Day }

export type ReadLog = Omit<TimeLog, 'ask' | 'leftAt'>;
export interface TimesRead extends TimesPlace {
  site: string; scope: string; logs: ReadLog[];
  /** İşi görünmeyen bir kaydın olduğu günler. O günlerin toplamı bilinmez, hiçbir satırına dokunulmaz. */
  blind: Day[];
  /** Sunucu saydığı kayıtların hepsini gösterdi. Değilse bu aralık hiç uygulanmaz. */
  whole: boolean;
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
/** Yazılacak sürenin anı: çalışılan günün öğleni, bu bilgisayarın saat farkıyla. GitLab ileri bir anı kabul etmez, bugün öğlenden önceyse az öncesi yazılır. */
export function spentAt(day: Day, now: number): string {
  const noon = instant(day, 720), just = now - 5 * 60_000, ms = noon < just ? noon : Math.max(just, Math.min(now, instant(day) + 60_000)), d = new Date(ms), away = -d.getTimezoneOffset(), two = (n: number) => String(n).padStart(2, '0');
  const zone = `${away < 0 ? '-' : '+'}${two(Math.floor(Math.abs(away) / 60))}:${two(Math.abs(away) % 60)}`;
  return `${new Date(ms + away * 60_000).toISOString().slice(0, 19)}${zone}`;
}
/** Sunucunun adı kullanıcının yazdığından farklı olabilir, projenin yolu olamaz. */
export function isIn(url: string, server: string, project: string) {
  const path = (site: string) => (site.includes('/') ? site.slice(site.indexOf('/')) : '');
  return path(siteOf(url)) === `${path(siteOf(server))}/${project.toLowerCase()}`;
}
/** Projenin ve hesabın kaydı. Başka hesaba ya da projeye geçince eski karşılıklar karşılaştırılmaz. */
export const scopeOf = (project: string, user: string) => `${project.toLowerCase()}|${fold(user)}`;
export const logId = (site: string, no: number) => `${site}/${no}`;

/** Yanıttan kullanıcının bu projedeki işlere, bu aralıkta yazdığı kayıtlar. */
export function sortTimes({ times, unread, total }: TimesAnswer, place: TimesPlace): TimesRead {
  const { server, project, user, from, to } = place, site = siteOf(server), scope = scopeOf(project, user), blind = new Set<Day>(), logs: ReadLog[] = [];
  let whole = !unread && (total === null || total <= times.length);
  for (const t of [...new Map(times.map((x) => [x.id, x])).values()].sort((a, b) => a.id - b.id)) {
    const day = dayOfTime(t.at), { issue, seconds } = t;
    if (!day) whole = false;
    else if (day < from || day > to || !seconds) continue;
    else if (!issue && !t.merge) blind.add(day);
    else if (issue && fold(t.username) === fold(user) && isIn(issue.url, server, project)) {
      logs.push({ id: logId(site, t.id), site, no: t.id, scope, day, iid: issue.iid, url: issue.url, title: clean(issue.title, 200) || `#${issue.iid}`, labels: issue.labels, seconds, summary: clean(t.summary) });
    }
  }
  return { ...place, site, scope, logs, blind: [...blind], whole };
}
