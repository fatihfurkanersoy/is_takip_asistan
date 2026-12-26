// GitLab’daki süre kayıtlarını Çalışma Günlüğü’yle karşılaştırır (K67). Ağa çıkmaz, geçmişe yazmaz: hangi satırların değişeceğini söyler.
// Temel kural: aynı işin aynı gündeki toplamı tutuyorsa fark yoktur. Kendi gününde karşılığı kesin olmayan kayıt eklenmez, sorulur. Aynı okuma ikinci kez hiçbir şeyi değiştirmez.
// Başka bir günün satırıyla hiçbir kayıt eşleşmez (K77): kendi gününe eklenir. Adı da süresi de aynı olan satır varsa yalnız haber verilir.
import type { Context } from './commands.ts';
import { diffDays, type Day } from './dates.ts';
import { placeIssue, siteOf } from './gitlab.ts';
import { bareIssue, keywords, normalText, rank, sameWord, wordsOf } from './match.ts';
import { byPos, Draft, type Change, type Id, type State, type TimeLog, type WorkEntry, type WorkLink, type WorkSource } from './model.ts';
import { clean, fold } from './text.ts';
import { isIn, logId, type TimesRead } from './timelogs.ts';
import { DAY_MINUTES, WORK_NOTE_MAX } from './work.ts';
import { newWork } from './work-rows.ts';

/** Aynı ad ve süreyle yazılmış satır en çok bu kadar gün uzakta aranır. */
const NEAR_DAYS = 14;
/** Eksi düzeltmenin karşılığı en çok bu kadar gün geride aranır. */
const BACK_DAYS = 31;
/** Bir kayıt için en çok bu kadar satır sorulur. */
const RIVALS = 4;

/** En kısa süre de kaybolmaz: bir dakikadan az olan artı kayıt bir dakikadır. */
export const minutesOf = (logs: readonly Pick<TimeLog, 'seconds'>[]) => {
  const seconds = logs.reduce((n, t) => n + t.seconds, 0);
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0;
};
/** GitLab’da karşılığı olduğu bilinen satır. İşareti kaldırılmış olabilir. */
export const isBacked = (e: Pick<WorkEntry, 'source'>) => !!e.source?.ids.length;
export const isTooLong = (t: Pick<TimeLog, 'seconds'>) => t.seconds > DAY_MINUTES * 60;

/** Günlükte görünecek ad ve sığmadıysa açıklamanın tamamı. */
function namesOf(t: TimeLog, title: string) {
  return { title: clean(t.summary, 200) || title, note: t.summary.length > 200 ? t.summary.slice(0, WORK_NOTE_MAX) : '' };
}
/** GitLab’dan gelen kaydı günlüğe işaretli bir satır olarak ekler. */
export function takeIn(d: Draft, ctx: Context, logs: TimeLog[]): WorkEntry {
  const t = logs[0]!, { project, title } = placeIssue(d.all('projects'), t.title, t.labels), minutes = minutesOf(logs);
  const e = newWork(d, ctx, {
    day: t.day, ...namesOf(t, title), minutes, projectId: project?.id ?? null, projectName: project?.name ?? null, link: linkOf(t), markedAt: ctx.now, markedMinutes: minutes,
    source: { site: t.site, scope: t.scope, ids: logs.map((x) => x.no), day: t.day, iid: t.iid, minutes },
  });
  d.put('workEntries', e);
  for (const x of logs) d.patch('timeLogs', x.id, { ask: null });
  return e;
}
/** GitLab’dan projesiz gelmiş çalışmalar: proje eklenince ya da adı ve etiketi değişince yerini bulur. Kullanıcının düzelttiği satıra dokunulmaz. */
export function placeWorks(d: Draft) {
  const projects = d.all('projects'), known = new Map<string, ReturnType<typeof placeIssue>>();
  for (const e of d.all('workEntries')) {
    if (e.projectId || e.projectName || !e.source || e.source.own || e.updatedAt !== e.createdAt) continue;
    const t = d.get('timeLogs', logId(e.source.site, e.source.ids[0] ?? 0));
    if (!t) continue;
    const key = [t.title, ...t.labels].join('\n'), place = known.get(key) ?? placeIssue(projects, t.title, t.labels);
    known.set(key, place);
    if (place.project) d.patch('workEntries', e.id, { projectId: place.project.id, projectName: place.project.name, title: namesOf(t, place.title).title });
  }
}
/** Kaydın işi. Projenin yolu adresten okunur, sunucu bir alt klasöre kurulmuşsa klasörün adı düşer. */
export function linkOf({ scope, iid, url }: Pick<TimeLog, 'scope' | 'iid' | 'url'>): WorkLink {
  const path = scope.split('|')[0]!;
  return { project: url.split('/-/')[0]!.split('/').slice(-path.split('/').length).join('/') || path, iid, url };
}

/** Kayıtları satıra bağlar ve işaretler. `share`, satırın payına düşen dakikadır. */
export function tie(d: Draft, ctx: Context, e: WorkEntry, logs: TimeLog[], share: number, more: Partial<WorkSource> = {}, table: 'workEntries' | 'hiddenWorks' = 'workEntries') {
  const t = logs[0]!, was = isBacked(e) ? e.source! : null, { gone: _, half: __, calm: ___, ...kept } = was ?? { site: t.site, ids: [], day: t.day, minutes: 0, own: true as const };
  const source: WorkSource = { ...kept, scope: t.scope, iid: kept.iid ?? t.iid, ids: [...new Set([...kept.ids, ...logs.map((x) => x.no)])], minutes: share, ...more };
  d.patch(table, e.id, { source, link: e.link ?? linkOf(t), markedAt: e.markedAt ?? ctx.now, markedMinutes: share });
  for (const x of logs) d.patch('timeLogs', x.id, { ask: null, leftAt: null });
}

/** İki metin aynı çalışmayı anlatıyor olabilir mi? Genel sözcükler, ancak metinde başka bir şey yoksa sayılır. */
export function isAlike(a: string, b: string) {
  if (isSame(a, b)) return true;
  const x = keywords(a), y = keywords(b), [p, q] = x.length && y.length ? [x, y] : [wordsOf(a), wordsOf(b)];
  return p.some((w) => q.some((v) => sameWord(w, v)));
}
const nameOf = (text: string) => fold(normalText(text));
export const isSame = (a: string, b: string) => !!nameOf(a) && nameOf(a) === nameOf(b);

/** Birlikte sayılan kayıtlar: tek kayıt ya da düzeltmesiyle birlikte bir kayıt. */
interface Unit { logs: TimeLog[]; minutes: number; text: string }
const unitOf = (logs: TimeLog[]): Unit => ({ logs, minutes: minutesOf(logs), text: logs.find((t) => t.summary)?.summary ?? '' });
/** Karşılık bekleyen satır. `need`, GitLab’da olması beklenip bilinmeyen dakikadır; süresi yazılmamışsa null. */
interface Open { e: WorkEntry; need: number | null; owner: boolean }

export interface TimeNews {
  /** Günlüğe eklenen satırlar. */
  added: Id[];
  /** GitLab’daki karşılığı ilk kez bulunan satırlar. */
  matched: Id[];
  /** GitLab’daki kaydı silinmiş satırlar. */
  gone: Id[];
  /** GitLab’dan gelmiş, süresi orada değişince günlükte de değişen satırlar. */
  changed: Id[];
}
export const noNews = (): TimeNews => ({ added: [], matched: [], gone: [], changed: [] });

export function reconcile(s: State, r: TimesRead, ctx: Context): { changes: Change[]; news: TimeNews } {
  const news = noNews();
  if (!r.whole) return { changes: [], news };
  const d = new Draft(s), blind = new Set(r.blind), inside = (day: Day) => day >= r.from && day <= r.to && !blind.has(day);
  const isGone = mirror(d, r, inside);
  dropGone(d, r, isGone, ctx, news);
  shareOut(d, r, ctx, news);

  // Sahibi olmayan kayıtlar. Birbirini götüren artı ve eksi hiç yazılmamış gibidir.
  const owned = new Set([...d.all('workEntries'), ...d.all('hiddenWorks')].flatMap((e) => (e.source?.site === r.site ? e.source.ids : [])));
  const free = d.all('timeLogs').filter((t) => !owned.has(t.no)).sort((a, b) => a.day.localeCompare(b.day) || a.no - b.no), voids = voided(free);
  for (const t of voids) if (t.ask) d.patch('timeLogs', t.id, { ask: null });
  // Sorulmuş kayda, günü bu okumada olmasa da yeniden bakılır: adayı bu arada kendi karşılığını bulmuş olabilir.
  const fresh = free.filter((t) => (inside(t.day) || t.ask) && !voids.has(t) && !isTooLong(t)), sites = new Set([`${r.site}/${r.project.toLowerCase()}`, ...d.all('timeLogs').map((t) => siteOf(t.url))]);
  const isHere = (e: WorkEntry) => !!e.link && sites.has(siteOf(e.link.url)) && isIn(e.link.url, r.server, r.project);

  const lone: TimeLog[] = [];
  for (const logs of Map.groupBy(fresh, (t) => `${t.day}/${t.iid}`).values()) {
    const { day, iid } = logs[0]!, rows = d.all('workEntries').filter((e) => e.day === day && e.link?.iid === iid && isHere(e)).sort(byPos);
    lone.push(...settle(d, ctx, logs, rows, news));
  }
  // Kendi gününde ve işinde karşılığı olmayanlar en son: işine göre bulunanlar bağlanmıştır. Eksiler, düşebilecekleri satırlar eklendikten sonra.
  const unbacked = lone.length ? d.all('workEntries').filter((e) => !isBacked(e)) : [];
  for (const t of lone.sort((a, b) => Number(a.seconds < 0) - Number(b.seconds < 0))) {
    const rivals = t.seconds > 0 ? sameDayOf(d, unbacked, t, isHere) : backOf(d, t);
    if (rivals.length || t.seconds < 0) d.patch('timeLogs', t.id, { ask: rivals.length ? rivals.map((e) => e.id) : null });
    else if (t.day <= ctx.today) {
      news.added.push(takeIn(d, ctx, [d.get('timeLogs', t.id)!]).id);
      const twins = twinsOf(d, unbacked, t, isHere);
      if (twins.length) d.patch('timeLogs', t.id, { ask: twins.map((e) => e.id) });
    }
  }

  // İşaretlenmiş ama GitLab’da bulunmayan satır: işareti durur, kontrol edilmesi istenir.
  const asked = new Set(d.all('timeLogs').flatMap((t) => t.ask ?? []));
  for (const e of d.all('workEntries')) {
    if (e.source && (e.source.site !== r.site || (e.source.scope !== undefined && e.source.scope !== r.scope))) continue;
    if (isBacked(e) || !inside(e.day) || !isHere(e)) continue;
    if (e.markedAt === null) {
      if (e.source) d.patch('workEntries', e.id, { source: null });
    } else if (!e.source && !asked.has(e.id)) d.patch('workEntries', e.id, { source: { site: r.site, scope: r.scope, ids: [], day: e.day, iid: e.link!.iid, minutes: 0, own: true, gone: true } });
  }
  return { changes: d.changes(), news };
}

/** Okunanı kopyaya geçirir. Tam okumada görünmeyen kayıt GitLab’da silinmiştir. */
function mirror(d: Draft, r: TimesRead, inside: (day: Day) => boolean) {
  const read = new Map(r.logs.filter((t) => inside(t.day)).map((t) => [t.id, t])), gone = new Set<number>();
  for (const old of d.all('timeLogs')) {
    if (old.scope !== r.scope || old.site !== r.site) d.remove('timeLogs', old.id);
    else if (inside(old.day) && !read.has(old.id)) {
      d.remove('timeLogs', old.id);
      gone.add(old.no);
    }
  }
  for (const t of read.values()) {
    const old = d.get('timeLogs', t.id);
    d.put('timeLogs', { ...t, ask: old?.ask ?? null, leftAt: old?.leftAt ?? null });
  }
  /** Kopyası hiç tutulmamış numaranın günü, satırın kaynağında yazar. */
  return (source: WorkSource, no: number) => gone.has(no) || (inside(source.day) && !d.get('timeLogs', logId(r.site, no)));
}
const isOurs = (e: WorkEntry, r: TimesRead) => !!e.source && e.source.site === r.site && (e.source.scope === undefined || e.source.scope === r.scope);

/** Silinen kayıtların numaraları satırlardan düşer. İşaretin kendisi kaldırılmaz: numaranın görünmemesi, sürenin yeniden gönderilmesi için yeterli değildir. */
function dropGone(d: Draft, r: TimesRead, isGone: (source: WorkSource, no: number) => boolean, ctx: Context, news: TimeNews) {
  for (const table of ['workEntries', 'hiddenWorks'] as const) for (const e of d.all(table)) {
    if (!isOurs(e, r) || !isBacked(e)) continue;
    const { calm: _, ...source } = e.source!, ids = source.ids.filter((no) => !isGone(source, no));
    if (ids.length === source.ids.length) continue;
    if (ids.length) d.patch(table, e.id, { source: { ...source, ids } });
    else if (e.markedAt === null && table === 'workEntries') d.patch(table, e.id, { source: null });
    else {
      d.patch(table, e.id, { source: { ...source, scope: r.scope, ids, minutes: 0, gone: true, was: { minutes: source.minutes, at: ctx.now } }, ...(e.markedAt !== null && { markedMinutes: e.minutes }) });
      if (table === 'workEntries') news.gone.push(e.id);
    }
  }
}

/** Satırların payları, kayıtların şimdiki süresinden. Bir kayıt birkaç satırı karşılıyorsa hepsi birlikte sayılır. */
function shareOut(d: Draft, r: TimesRead, ctx: Context, news: TimeNews) {
  const rows = [...d.all('workEntries').map((e) => ({ table: 'workEntries' as const, e })), ...d.all('hiddenWorks').map((e) => ({ table: 'hiddenWorks' as const, e }))].filter(({ e }) => isOurs(e, r) && isBacked(e));
  for (const group of partners(rows, ({ e }) => e.source!.ids)) {
    const logs = [...new Set(group.flatMap(({ e }) => e.source!.ids))].map((no) => d.get('timeLogs', logId(r.site, no)));
    // Bir bölümü henüz okunmamış eski kayıt: tamamı bilinmeden payı değişmez.
    if (logs.some((t) => !t)) continue;
    const total = minutesOf(logs as TimeLog[]), shares = split(total, group.map(({ e }) => e));
    group.forEach(({ table, e }, i) => {
      const { half, ...source } = e.source!, share = shares[i]!, iid = source.iid ?? e.link?.iid;
      // GitLab’dan gelen satır, kullanıcı süresini değiştirmediyse oradaki düzeltmeyi izler.
      const follows = !source.own && table === 'workEntries' && e.minutes === source.minutes && share > 0 && share !== source.minutes;
      if (follows) news.changed.push(e.id);
      d.patch(table, e.id, {
        source: { ...source, scope: r.scope, ...(iid && { iid }), minutes: share, ...(half && share < (e.minutes ?? 0) && { half }), ...(follows && { was: { minutes: source.minutes, at: ctx.now } }) }, ...(e.markedAt !== null && { markedMinutes: share }), ...(follows && { minutes: share, updatedAt: ctx.now }),
      });
    });
  }
}
/** Ortak kaydı olan satırlar birlikte. */
export function partners<T>(rows: T[], idsOf: (row: T) => readonly number[]): T[][] {
  const groups: { ids: Set<number>; rows: T[] }[] = [];
  for (const row of rows) {
    const ids = idsOf(row), met = groups.filter((g) => ids.some((id) => g.ids.has(id))), whole = { ids: new Set([...ids, ...met.flatMap((g) => [...g.ids])]), rows: [...met.flatMap((g) => g.rows), row] };
    for (const g of met) groups.splice(groups.indexOf(g), 1);
    groups.push(whole);
  }
  return groups.map((g) => g.rows);
}
function split(total: number, rows: WorkEntry[]): number[] {
  if (rows.length === 1) return [total];
  const sum = (list: readonly (number | null)[]) => list.reduce<number>((n, x) => n + (x ?? 0), 0), were = rows.map((e) => e.source!.minutes), now = rows.map((e) => e.minutes);
  if (sum(were) === total) return were;
  if (!now.includes(null) && sum(now) === total) return now as number[];
  // Ortak kaydın süresi değişti: fark, payı onu kaldıran ilk satırda görünür.
  const over = total - sum(were), at = Math.max(0, were.findIndex((n) => n + over > 0));
  return were.map((n, i) => (i === at ? Math.max(0, n + over) : n));
}

/** Aynı işte, aynı süreyle geri alınmış kayıtlar ve geri alan eksiler. */
function voided(free: TimeLog[]): Set<TimeLog> {
  const out = new Set<TimeLog>();
  for (const n of free) {
    if (n.seconds >= 0) continue;
    const p = free.filter((t) => !out.has(t) && t.seconds === -n.seconds && t.iid === n.iid && t.no < n.no && t.day <= n.day && diffDays(t.day, n.day) <= BACK_DAYS).at(-1);
    if (p) out.add(p).add(n);
  }
  return out;
}

/** Bir işin bir gündeki sahipsiz kayıtlarını o günün satırlarıyla eşler. Hiçbir satırı ilgilendirmeyenler geri döner. */
function settle(d: Draft, ctx: Context, logs: TimeLog[], rows: WorkEntry[], news: TimeNews): TimeLog[] {
  const live = (e: WorkEntry) => d.get('workEntries', e.id)!, shared = new Set(partners(rows.filter(isBacked), (e) => e.source!.ids).filter((g) => g.length > 1).flat());
  // İşareti kaldırılmış satır kendi kaydını taşır, yenisini beklemez.
  let open: Open[] = rows.flatMap((e): Open[] => {
    if (!isBacked(e)) return [{ e, need: e.minutes, owner: false }];
    const need = (e.minutes ?? 0) - e.source!.minutes;
    return e.markedAt !== null && need > 0 && !shared.has(e) ? [{ e, need, owner: true }] : [];
  });
  const bind = (o: Open, units: Unit[], share = minutesOf(units.flatMap((u) => u.logs))) => {
    const e = live(o.e), was = isBacked(e) ? e.source!.minutes : 0;
    if (!isBacked(e)) news.matched.push(e.id);
    tie(d, ctx, e, units.flatMap((u) => u.logs), was + share);
    open = open.filter((x) => x !== o);
  };

  // Eksi düzeltme: o gün tek kayıt varsa ondan düşer. Birkaç kayıt varsa hangisinin düzeltildiği bilinmez.
  const plus = logs.filter((t) => t.seconds > 0), minus = logs.filter((t) => t.seconds < 0), owners = rows.filter(isBacked), cut = minus.reduce((n, t) => n + t.seconds, 0);
  let units = plus.map((t) => unitOf([t])), lone: TimeLog[] = minus;
  if (minus.length && plus.length === 1 && !owners.length && plus[0]!.seconds + cut > 0) (units = [unitOf(logs)]), (lone = []);
  else if (minus.length && !plus.length && owners.length === 1 && !shared.has(owners[0]!) && owners[0]!.source!.minutes * 60 + cut > 0) {
    const e = owners[0]!, { source, minutes } = e, share = Math.max(1, Math.round(source!.minutes + cut / 60));
    d.patch('workEntries', e.id, {
      source: { ...source!, ids: [...source!.ids, ...minus.map((t) => t.no)], minutes: share }, ...(e.markedAt !== null && { markedMinutes: share }), ...(!source!.own && minutes === source!.minutes && { minutes: share, updatedAt: ctx.now }),
    });
    for (const t of minus) d.patch('timeLogs', t.id, { ask: null });
    return [];
  }

  // 1. Toplam tutuyor: açıklama ve satır sayısı farklı olsa da fark yoktur. Önce hepsi, sonra yalnız günlüktekiler, sonra elle işaretlenenler.
  const all = [...units, ...(lone.length ? [unitOf(lone)] : [])], total = minutesOf(all.flatMap((u) => u.logs));
  for (const some of [open, open.filter((o) => !o.owner), open.filter((o) => !o.owner && o.e.markedAt !== null)]) {
    if (!some.length || !total || some.some((o) => o.need === null) || some.reduce((n, o) => n + o.need!, 0) !== total) continue;
    matchAll([...some], lone.length ? [unitOf(logs)] : units, bind);
    return [];
  }

  // 2. Adı aynı olan tek satır.
  for (const u of [...units]) {
    const same = open.filter((o) => isSame(o.e.title, u.text) && (!o.owner || o.need! >= u.minutes)), pick = same.length > 1 ? same.find((o) => o.need === u.minutes) : same[0];
    if (!pick) continue;
    const mates = pick.owner ? [u] : units.filter((x) => x === u || (same.length === 1 && isSame(x.text, u.text)));
    units = units.filter((x) => !mates.includes(x));
    bind(pick, mates);
  }
  // 3. Süresi yalnız bir satırı tutan, açıklaması ona aykırı olmayan kayıt.
  const suits = (o: Open, u: Unit) => !u.text || isAlike(o.e.title, u.text) || (!o.owner && o.e.markedAt !== null);
  for (const u of [...units]) {
    const same = open.filter((o) => o.need === u.minutes);
    if (same.length !== 1 || units.filter((x) => x.minutes === u.minutes).length > 1 || !suits(same[0]!, u)) continue;
    units = units.filter((x) => x !== u);
    bind(same[0]!, [u]);
  }
  // 4. Tek kayıt, tek satır: süreleri farklı aynı çalışma. Fark satırda görünür, yeni satır açılmaz.
  const rest = open.filter((o) => !o.owner);
  if (units.length === 1 && rest.length === 1 && suits(rest[0]!, units[0]!)) {
    bind(rest[0]!, units);
    units = [];
  }
  // 5. Kalanlardan bir satıra ait olabilecek olan sorulur, olamayacak olan ayrı bir çalışmadır.
  for (const u of units) {
    const rivals = open.filter((o) => !o.owner && (o.need === u.minutes || suits(o, u))).map((o) => o.e.id);
    if (rivals.length) for (const t of u.logs) d.patch('timeLogs', t.id, { ask: rivals.slice(0, RIVALS) });
    else if (u.logs.length > 1) news.added.push(takeIn(d, ctx, u.logs.map((t) => d.get('timeLogs', t.id)!)).id);
    else lone.push(...u.logs);
  }
  return lone;
}
/** Toplamı tutan satırlarla kayıtlar: birebir olanlar kendi satırına, kalanlar topluca kalanlara. */
function matchAll(rows: Open[], units: Unit[], bind: (o: Open, units: Unit[], share?: number) => void) {
  for (const test of [(o: Open, u: Unit) => o.need === u.minutes && isSame(o.e.title, u.text), (o: Open, u: Unit) => o.need === u.minutes && isAlike(o.e.title, u.text), (o: Open, u: Unit) => o.need === u.minutes]) {
    for (const u of [...units]) {
      const at = rows.findIndex((o) => test(o, u));
      if (at < 0) continue;
      bind(rows.splice(at, 1)[0]!, [u]);
      units = units.filter((x) => x !== u);
    }
  }
  if (rows.length === 1 || !units.length) return void (rows[0] && units.length && bind(rows[0], units));
  for (const o of rows) bind(o, units, o.need!);
}

/** Kendisinde iş yazmıyorsa görevinin ya da başlığının işidir. */
function issueOf(d: Draft, e: WorkEntry) {
  const task = d.get('tasks', e.taskId);
  return e.link ?? task?.link ?? d.get('sections', task?.sectionId ?? null)?.link ?? null;
}
type Here = (e: WorkEntry) => boolean;
/** Kaydın kendi gününde, o işe bağlanmadan yazılmış aynı çalışma olabilecek satırlar. */
function sameDayOf(d: Draft, unbacked: WorkEntry[], t: TimeLog, isHere: Here): WorkEntry[] {
  const rows = unbacked.filter((e) => e.day === t.day && !e.link);
  if (!rows.length) return [];
  const projects = d.all('projects'), minutes = minutesOf([t]), place = placeIssue(projects, t.title, t.labels);
  const issue = { ...bareIssue(linkOf(t), 'assigned'), title: t.title, labels: t.labels, projectId: place.project?.id ?? null };
  return rows.filter((e) => {
    const link = issueOf(d, e), marked = e.markedAt !== null;
    if (link) return link.iid === t.iid && isHere({ ...e, link }) && (marked || !t.summary || e.minutes === minutes || isAlike(e.title, t.summary));
    if (e.projectId && issue.projectId && e.projectId !== issue.projectId && !isSame(e.title, t.summary)) return false;
    return (marked && e.minutes === minutes) || isSame(e.title, t.summary) || (e.minutes === minutes && !!t.summary && isAlike(e.title, t.summary))
      || !!rank(e.title, { scope: '', issues: [issue], at: null }, { projects, projectId: e.projectId, prefs: [], closed: true })[0]?.near;
  }).sort((a, b) => Number(b.minutes === minutes) - Number(a.minutes === minutes) || byPos(a, b)).slice(0, RIVALS);
}
/** Başka bir güne aynı adla ve aynı süreyle yazılmış, GitLab’da karşılığı olmayan satırlar, en yakını önce. Yanlış olmayabilir: yalnız haber verilir. */
function twinsOf(d: Draft, unbacked: WorkEntry[], t: TimeLog, isHere: Here): WorkEntry[] {
  const minutes = minutesOf([t]), far = (e: WorkEntry) => Math.abs(diffDays(e.day, t.day));
  return unbacked.filter((e) => {
    if (e.minutes !== minutes || e.day === t.day || far(e) > NEAR_DAYS || !isSame(e.title, t.summary)) return false;
    const link = issueOf(d, e);
    return !link || (link.iid === t.iid && isHere({ ...e, link }));
  }).sort((a, b) => far(a) - far(b) || byPos(a, b)).slice(0, RIVALS);
}
/** Eksi düzeltmenin düşülebileceği satırlar: aynı işin GitLab’da kaydı olan önceki günleri. */
const backOf = (d: Draft, t: TimeLog): WorkEntry[] =>
  d.all('workEntries').filter((e) => isBacked(e) && e.source!.iid === t.iid && e.source!.minutes > 0 && e.day <= t.day && diffDays(e.day, t.day) <= BACK_DAYS)
    .sort((a, b) => b.day.localeCompare(a.day) || Number(b.source!.minutes * 60 >= -t.seconds) - Number(a.source!.minutes * 60 >= -t.seconds) || byPos(a, b)).slice(0, RIVALS);

/** Kayıt GitLab’dan silindi. `cleared` satırının işareti de kalkar; öbürleri yeniden yazılana kadar yarım kalmış sayılır. */
export function released(s: State, log: TimeLog, cleared: Id | null): Change[] {
  const d = new Draft(s);
  d.remove('timeLogs', log.id);
  for (const table of ['workEntries', 'hiddenWorks'] as const) for (const e of d.all(table)) {
    if (e.source?.site !== log.site || !e.source.ids.includes(log.no)) continue;
    const { calm: _, ...source } = e.source, ids = source.ids.filter((no) => no !== log.no), minutes = Math.min(source.minutes, minutesOf(ids.map((no) => d.get('timeLogs', logId(log.site, no))).filter((t) => t !== undefined)));
    if (e.id === cleared && !ids.length) d.patch(table, e.id, { source: null, markedAt: null, markedMinutes: null });
    else d.patch(table, e.id, { source: { ...source, ids, minutes, ...(e.id !== cleared && { half: true as const }) }, ...(e.markedAt !== null && { markedMinutes: minutes }) });
  }
  return d.changes();
}
/** Satır için yazılan yeni kayıt. */
export function written(s: State, entry: Id, log: Omit<TimeLog, 'ask' | 'leftAt'>, ctx: Context): Change[] {
  const d = new Draft(s), t: TimeLog = { ...log, ask: null, leftAt: null }, table = d.get('workEntries', entry) ? 'workEntries' : 'hiddenWorks', e = d.get(table, entry);
  d.put('timeLogs', t);
  if (e) tie(d, ctx, e, [t], (isBacked(e) ? e.source!.minutes : 0) + minutesOf([t]), { own: true }, table);
  return d.changes();
}
/**
 * Eklenişi geri alınan ama süresi GitLab’da duran satır günlükte kalır, yoksa sonraki eşitlemede başka bir adla geri gelirdi.
 * Gizlenirken ya da “Ayrı çalışma” denirken doğan satır, kaydının yeri de geri alındığı için kalmaz.
 */
export function keepBacked(s: State, changes: Change[]): Change[] {
  const moved = new Set(changes.filter((c) => c.t === 'hiddenWorks' && c.a).map((c) => c.id)), freed = new Set(changes.filter((c) => c.t === 'timeLogs' && (c.a as Partial<TimeLog> | null)?.ask).map((c) => c.id));
  return changes.filter((c) => {
    const source = c.t === 'workEntries' && c.a === null ? s.workEntries[c.id]?.source : null;
    return !source?.ids.length || moved.has(c.id) || source.ids.some((no) => freed.has(logId(source.site, no)));
  });
}
