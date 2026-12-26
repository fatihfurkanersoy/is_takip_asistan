// Günlük ile GitLab arasındaki farkların ekrandaki hâli: satırın yanındaki not, uyarı üçgenindeki sayı ve paneldeki sıra.
// Kayıt değiştirmez, sunucuya gitmez. Farkı kendisi bulur: satırın süresi değişince okuma beklenmeden görünür.
import { fmtShort, type Day } from './dates.ts';
import { byPos, type Id, type State, type TimeLog, type WorkEntry } from './model.ts';
import { logId } from './timelogs.ts';
import { isBacked, isSame, isTooLong } from './time-sync.ts';
import { shortSpan } from './work.ts';

/**
 * Satırın GitLab’dan farkı. `half` silinip yeniden yazılamadı, `gone` işaretli ama GitLab’da yok, `kept` işareti kaldırıldı ama GitLab’da duruyor,
 * `moved` başka günde ya da işte, `blank` günlükte süresi yok, `short` GitLab’da eksik, `over` fazla.
 */
export type Gap = 'half' | 'gone' | 'kept' | 'moved' | 'blank' | 'short' | 'over';

type Logs = State['timeLogs'];
/** Satırın GitLab’daki günü ve işi. */
export function placeOf(e: WorkEntry, logs: Logs): { day: Day; iid: number | null } {
  const s = e.source!, first = s.ids.map((no) => logs[logId(s.site, no)]).find((t) => t && t.seconds > 0);
  return { day: first?.day ?? s.day, iid: first?.iid ?? s.iid ?? null };
}
function isMoved(e: WorkEntry, logs: Logs) {
  const { day, iid } = placeOf(e, logs), scope = e.source!.scope?.split('|')[0];
  if (e.source!.late) return false;
  return day !== e.day || (iid !== null && iid !== e.link?.iid) || (!!scope && !!e.link && e.link.project.toLowerCase() !== scope);
}
export function gapOf(e: WorkEntry, logs: Logs): Gap | null {
  const s = e.source;
  if (!s) return null;
  if (!s.ids.length) return e.markedAt === null ? null : s.half ? 'half' : s.gone ? 'gone' : null;
  if (e.markedAt === null) return 'kept';
  if (isMoved(e, logs)) return 'moved';
  if (e.minutes === null) return 'blank';
  if (e.minutes > s.minutes) return s.half ? 'half' : 'short';
  return e.minutes < s.minutes ? 'over' : null;
}
/** “Böyle kalsın” denirken saklanan imza. Sürelerden, günden ya da işten biri değişince artık tutmaz ve yeniden sorulur. */
export const signOf = (e: WorkEntry, gap: Gap) => [gap, e.minutes ?? '', e.source!.minutes, e.day, e.link?.iid ?? ''].join('/');
export const isCalm = (e: WorkEntry, gap: Gap) => e.source?.calm === signOf(e, gap);

/** Satırın yanında yazan kısa not. */
export function gapText(e: WorkEntry, gap: Gap, logs: Logs, today: Day): string {
  const at = e.source!.minutes, diff = (e.minutes ?? 0) - at;
  if (gap === 'moved') {
    const { day, iid } = placeOf(e, logs);
    return iid !== null && iid !== e.link?.iid ? `GitLab’da #${iid} altında` : day !== e.day ? `GitLab’da ${day === today ? 'bugün' : fmtShort(day)} gününde` : 'GitLab’da başka projede';
  }
  if (gap === 'half') return 'Düzeltme yarım kaldı';
  if (gap === 'gone') return 'GitLab’da bulunamadı';
  if (gap === 'kept') return 'GitLab’da kayıt var';
  if (gap === 'blank') return `GitLab’da ${shortSpan(at)}`;
  return `GitLab’da ${shortSpan(Math.abs(diff))} ${diff > 0 ? 'eksik' : 'fazla'}`;
}

/**
 * Satırın farkı, karşılığı belli olmayan bir kayıt (`ask`), karşılığı belli olmayan eksi düzeltme (`minus`), bir güne sığmayan kayıt (`long`)
 * ya da kendi gününe eklenmiş, aynısı başka günlerde de yazan kayıt (`twin`).
 */
export type Trouble = { key: Id; day: Day; calm: boolean } & (
  | { kind: Gap; entry: WorkEntry }
  | { kind: 'ask' | 'minus' | 'long' | 'twin'; log: TimeLog; rivals: WorkEntry[] }
);
/** Kullanıcının bakması gerekenler, en yeni gün önce. Aynı sorun bir kez yazar. `scope` verilirse başka hesabın ve projenin farkları sayılmaz. */
export function troublesOf(s: State, scope?: string | null): Trouble[] {
  const isHere = (own: string | undefined) => scope === undefined || !own || own === scope;
  const entries = Object.values(s.workEntries).filter((e) => isHere(e.source?.scope)), owned = new Set([...entries, ...Object.values(s.hiddenWorks)].flatMap((e) => (e.source ? e.source.ids.map((no) => logId(e.source!.site, no)) : [])));
  const free = Object.values(s.timeLogs).filter((t) => (t.ask || isTooLong(t)) && isHere(t.scope) && !owned.has(t.id)), asked = new Set<Id>();
  const out: Trouble[] = free.flatMap((log): Trouble[] => {
    const kind = log.seconds < 0 ? 'minus' : log.ask ? 'ask' : 'long', rivals = (log.ask ?? []).map((id) => s.workEntries[id]).filter((e) => e !== undefined).filter((e) => isBacked(e) === (kind === 'minus'));
    if (kind !== 'long' && !rivals.length) return [];
    if (log.leftAt === null && kind === 'ask') for (const e of rivals) asked.add(e.id);
    return [{ key: log.id, day: log.day, calm: log.leftAt !== null, kind, log, rivals }];
  });
  for (const entry of entries) {
    // Süresi ya da adı düzeltilen, silinen ve GitLab’da kendi kaydını bulan satır artık aynısı değildir.
    for (const no of entry.source?.ids ?? []) {
      const log = s.timeLogs[logId(entry.source!.site, no)], rivals = (log?.ask ?? []).map((id) => s.workEntries[id]).filter((e) => e !== undefined).filter((e) => !isBacked(e) && e.minutes === entry.minutes && isSame(e.title, entry.title));
      if (!log || log.seconds < 0 || !rivals.length) continue;
      if (log.leftAt === null) for (const e of rivals) asked.add(e.id);
      out.push({ key: log.id, day: entry.day, calm: log.leftAt !== null, kind: 'twin', log, rivals });
    }
  }
  for (const entry of entries) {
    const kind = gapOf(entry, s.timeLogs);
    // Bulunamayan satır bir kaydın olası karşılığıysa zaten orada sorulur.
    if (kind && !(kind === 'gone' && asked.has(entry.id))) out.push({ key: entry.id, day: entry.day, calm: isCalm(entry, kind), kind, entry });
  }
  const placeIn = (t: Trouble) => ('entry' in t ? t.entry.pos : t.rivals[0]?.pos ?? 0);
  return out.sort((a, b) => b.day.localeCompare(a.day) || byPos({ pos: placeIn(a) }, { pos: placeIn(b) }) || a.key.localeCompare(b.key));
}
/** Hangi satır, hangi kaydın olası karşılığı ya da aynısı? O kayıt çözülmeden satır GitLab’a gönderilmez. */
export function askedOf(troubles: readonly Trouble[]): Map<Id, Id> {
  return new Map(troubles.flatMap((t) => ((t.kind === 'ask' || t.kind === 'twin') && !t.calm ? t.rivals.map((e) => [e.id, t.key] as const) : [])));
}
