// GitLab’a yazılacak ya da oradan silinecek süreler (K68, K70). Ağa çıkmaz: neyin değişeceğini söyler, onu kullanıcı onaylar, times.ts uygular.
// Yalnız satırın kendi kayıtlarına dokunur. Kayıt başka satırları da karşılıyorsa onların payı yeniden yazılır.
import { fmtShort, type Day } from './dates.ts';
import { byPos, type Id, type State, type TimeLog, type WorkEntry, type WorkLink } from './model.ts';
import { clean } from './text.ts';
import { logId } from './timelogs.ts';
import { isBacked, linkOf, minutesOf, partners } from './time-sync.ts';
import { gapOf, placeOf, strayOf } from './time-view.ts';
import { shortSpan, sumOf } from './work.ts';

/** GitLab’ın kabul ettiği en uzun açıklama. */
const SUMMARY = 255;
/** Bir satır için açılacak yeni süre kaydı. `mates` doluysa o satırlarla ortaktır. */
export interface TimeAdd { entry: Id; link: WorkLink; day: Day; minutes: number; summary: string; mates?: Id[] }
export interface TimePlan { remove: TimeLog[]; add: TimeAdd[] }
const nothing: TimePlan = { remove: [], add: [] };

/** Satırın GitLab’da bilinen kayıtları. */
export const logsOf = (s: State, e: Pick<WorkEntry, 'source'>): TimeLog[] => (e.source?.ids ?? []).map((no) => s.timeLogs[logId(e.source!.site, no)]).filter((t) => t !== undefined);
/** Aynı kaydı paylaşan öbür satırlar, gizlenenler de içinde. */
export function matesIn(s: State, e: WorkEntry): WorkEntry[] {
  if (!isBacked(e)) return [];
  const rows = [...Object.values(s.workEntries), ...Object.values(s.hiddenWorks)].filter((x) => isBacked(x) && x.source!.site === e.source!.site);
  return partners(rows, (x) => x.source!.ids).find((g) => g.some((x) => x.id === e.id))?.filter((x) => x.id !== e.id) ?? [];
}
const addFor = (e: WorkEntry, link: WorkLink, day: Day, minutes: number): TimeAdd => ({ entry: e.id, link, day, minutes, summary: clean(e.title, SUMMARY) });
/** Satır GitLab’dan ayrılınca silinecekler. Ortak kayıtta öbür satırların payı kendi adlarıyla yeniden yazılır. */
function apart(s: State, e: WorkEntry): TimePlan {
  const mates = matesIn(s, e), remove = [...new Set([e, ...mates].flatMap((x) => logsOf(s, x)))];
  return { remove, add: mates.filter((x) => x.source!.minutes > 0).map((x) => { const at = placeOf(x, s.timeLogs), log = logsOf(s, x)[0]!; return addFor(x, linkOf(log), at.day, x.source!.minutes); }) };
}

/** Henüz GitLab’da olmayan satır: yalnız kendi süresi, çalışıldığı güne. */
export const sendPlan = (e: WorkEntry): TimePlan => (e.link && e.minutes ? { remove: [], add: [addFor(e, e.link, e.day, e.minutes)] } : nothing);
/** Satırın farkını kapatır. Artışta eski kayıt durur, yalnız fark eklenir. Azalışta fark kadar ayrı bir kayıt varsa yalnız o silinir. */
export function fixPlan(s: State, e: WorkEntry): TimePlan {
  const gap = gapOf(e, s.timeLogs);
  if (!gap || !e.minutes || gap === 'blank' || gap === 'kept') return nothing;
  if (gap === 'gone' || !isBacked(e)) return sendPlan(e);
  if (gap === 'pool') return poolPlan(s, e);
  const all = apart(s, e), logs = logsOf(s, e), at = placeOf(e, s.timeLogs), link = logs[0] ? linkOf(logs[0]) : e.link!;
  if (gap === 'moved') {
    if (!e.link) return nothing;
    // Yerinde duran kayıtlara dokunulmaz, yalnız başka günde ya da işte olanlar taşınır.
    const stray = strayOf(e, s.timeLogs), right = logs.filter((t) => !stray.includes(t)), rest = e.minutes - minutesOf(right);
    if (right.length && rest >= 0 && !all.add.length && logs.every((t) => t.seconds > 0)) return { remove: stray, add: rest ? [addFor(e, e.link, e.day, rest)] : [] };
    return { remove: all.remove, add: [addFor(e, e.link, e.day, e.minutes), ...all.add] };
  }
  const diff = e.minutes - e.source!.minutes;
  if (diff > 0) return { remove: [], add: [addFor(e, link, at.day, diff)] };
  const extra = all.add.length || logs.some((t) => t.seconds < 0) ? undefined : logs.findLast((t) => t.seconds === -diff * 60);
  if (extra && logs.length > 1) return { remove: [extra], add: [] };
  // Eklenmiş kayıtlardan biri farktan uzunsa yalnız o kısaltılır, ilk kayıt durur.
  const cut = all.add.length || logs.some((t) => t.seconds < 0) ? undefined : logs.findLast((t) => t.seconds > -diff * 60);
  return cut ? { remove: [cut], add: [addFor(e, link, at.day, minutesOf([cut]) + diff)] } : { remove: all.remove, add: [addFor(e, link, at.day, e.minutes), ...all.add] };
}
/** Ortak kaydı değişen satırlar: eksik olan tek ortak kayıtla eklenir. GitLab’daki fazlaysa her satır kendi süresiyle yeniden yazılır. */
function poolPlan(s: State, e: WorkEntry): TimePlan {
  const rows = [e, ...matesIn(s, e)].sort(byPos), logs = [...new Set(rows.flatMap((x) => logsOf(s, x)))], first = logs[0];
  if (!first || rows.some((x) => !x.minutes)) return nothing;
  const link = linkOf(first), diff = sumOf(rows) - minutesOf(logs);
  if (diff < 0) return { remove: logs, add: rows.map((x) => addFor(x, link, first.day, x.minutes!)) };
  return { remove: [], add: [{ entry: e.id, link, day: first.day, minutes: diff, summary: clean(rows.map((x) => x.title).join(', '), SUMMARY), mates: rows.filter((x) => x !== e).map((x) => x.id) }] };
}
/** Satırın sürelerini GitLab’dan siler. Payı bilinmeyen satırınki silinemez. */
export const clearPlan = (s: State, e: WorkEntry): TimePlan => (isBacked(e) && !e.source!.pool ? apart(s, e) : nothing);

/** Onaylanan ile şimdiki plan aynı mı? Arada GitLab ya da günlük değiştiyse eski onay kullanılmaz. */
export const planSign = ({ remove, add }: TimePlan) => JSON.stringify([remove.map((t) => t.no), add.map((a) => [a.entry, a.link.iid, a.day, a.minutes])]);

const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ve ${parts.at(-1)}` : (parts[0] ?? ''));
/** “GitLab’daki 1 sa kaydı silinip yerine 45 dk yazılacak.” Yalnız ekleyen plan onay istemez, yine de böyle anlatılır. */
export function planText({ remove, add }: TimePlan): string {
  const gone = remove.length ? `GitLab’daki ${listed(remove.map((t) => shortSpan(Math.round(t.seconds / 60))))} ${remove.length > 1 ? 'kayıtları' : 'kaydı'}` : '';
  const place = (a: TimeAdd) => {
    const t = remove[0], other = t && (t.iid !== a.link.iid || t.day !== a.day);
    return `${other ? `${fmtShort(a.day)} gününe #${a.link.iid} için ` : ''}${shortSpan(a.minutes)}`;
  };
  const come = listed(add.map(place));
  if (!add.length) return gone ? `${gone} silinecek.` : '';
  return gone ? `${gone} silinip yerine ${come} yazılacak.` : `GitLab’a ${come} eklenecek.`;
}
