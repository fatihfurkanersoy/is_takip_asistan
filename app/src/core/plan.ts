import { attended, meetingsBetween, meetingsOn, type Occurrence } from './calendar.ts';
import { addDays, dayAt, diffDays, instant, SATURDAY, SUNDAY, weekOf, type Day } from './dates.ts';
import { allSteps, byPos, type Id, type Section, type State, type Suggestion, type Task } from './model.ts';

/** Kaç gün geciktiği. Planlanan günden sayılır, `due` doğruysa işin günü yoktur ve son günden sayılmıştır. */
export interface Late { days: number; due: boolean }
/** Haftada görünen iş. `carried` kaç haftadır devrettiğini söyler; kayıt değişmez, yalnız görünüm taşınır. */
export type PlannedTask = Task & { carried: number; late: Late | null };
export interface PlanView { open: PlannedTask[]; late: PlannedTask[]; day: PlannedTask[]; pool: PlannedTask[]; done: PlannedTask[] }

export function planned(t: Task, today: Day): PlannedTask {
  const now = weekOf(today);
  if (t.doneAt || !t.week || t.week > now) return { ...t, carried: 0, late: null };
  // Asistan’ın koyduğu gün geçince iş haftanın esnek işlerine döner. Gecikmeyi yalnız kullanıcının verdiği tarih saydırır.
  const own = t.day && t.day < today && t.day === t.autoDue ? null : t.day;
  // Günü bugün ya da ileri olan iş, son günü geçmiş olsa da gecikmiş sayılmaz: kullanıcı onu yeniden planlamıştır.
  const day = own ?? t.due;
  return { ...t, week: now, day: own, carried: diffDays(t.week, now) / 7, late: day && day < today ? { days: diffDays(day, today), due: !own } : null };
}

/**
 * Yeni göreve kendiliğinden konan son gün. Bağlanan işin kendi teslimi bu takvim haftasındaysa ya da geçtiyse bugündür, öbür durumlarda bu haftanın cumartesisidir.
 * Pazar günü o cumartesi geçmiştir, yine bugün konur. Yalnız görev oluşturulurken kullanılır, sonradan yeniden hesaplanmaz.
 */
export function defaultDue(today: Day, issueDue: Day | null = null): Day {
  const week = weekOf(today), saturday = addDays(week, SATURDAY);
  return saturday < today || (issueDue && issueDue <= addDays(week, SUNDAY)) ? today : saturday;
}
/** Yeni görev için belirtilenler. */
export interface Wish {
  /** Elle seçilen son gün. Boşsa kullanıcı tarihi kaldırmıştır. */
  own?: Day | '' | undefined;
  /** Cümlede yazanlar: “cumaya kadar”, “yarın”, “haftaya”. */
  said?: { due: Day | null; day: Day | null; week: Day | null } | null;
  /** Formun açıldığı gün ya da hafta. */
  day?: Day | null | undefined; week?: Day | null | undefined;
  /** Bağlanan işin GitLab’daki kendi teslimi. */
  issueDue?: Day | null | undefined;
}
/** Yeni görevin haftalık listedeki yeri. Formda tek tarih görünür: kullanıcının verdiği `due`, vermediyse Asistan’ın koyduğu `autoDue`. İkisi birden dolmaz. */
export interface Slot { due: Day | null; autoDue: Day | null; day: Day | null; week: Day }
/**
 * Elle seçilen ya da kaldırılan tarih cümledekinden, cümledeki de formun açıldığı yerden önce gelir.
 * Görev bir güne ancak tarihi bugünse ya da o gün belirtildiyse konur: gizli bir plan, görünen son günden önce gecikme saydırırdı.
 */
export function slotOf(today: Day, { own, said, day, week, issueDue }: Wish): Slot {
  const now = weekOf(today), spoken = !!(said?.day || said?.week);
  // Geçmiş bir günde ya da haftada açılan form, bugünkü gibi davranır.
  const on = spoken ? said!.day : day && day >= today ? day : null, from = on ?? (spoken ? said!.week! : week), list = from && weekOf(from) > now ? weekOf(from) : now;
  const given = own ?? said?.due ?? on ?? null, due = given || null, autoDue = given === null ? (list > now ? addDays(list, SATURDAY) : defaultDue(today, issueDue)) : null, shown = due ?? autoDue;
  const planned = !shown ? null : said?.day && said.day <= shown ? said.day : shown === today || shown === on ? shown : null;
  // Son günü listenin haftasından önceyse görev o güne yetişsin diye daha erken görünür.
  return { due, autoDue, day: planned, week: planned ? weekOf(planned) : due && due < list ? (weekOf(due) > now ? weekOf(due) : now) : list };
}

/**
 * Son günü değişen görev. Listedeki günü eski tarihten geliyorsa, yani Asistan koyduysa ya da son günün kendisiyse, onunla birlikte kalkar:
 * yoksa ertelenen iş eski gününden gecikmeye devam ederdi. Kullanıcının ayrıca seçtiği gün durur.
 * Günü seçilmemiş iş de son gününden sonraki bir haftada bekletilmez: “haftaya” diye eklenen işin son günü bugün olunca iş bugün görünür.
 */
export function withDue<T extends Pick<Task, 'week' | 'day' | 'due' | 'autoDue'>>(t: T, due: Day | null, today: Day): T {
  const next = { ...t, due, autoDue: null };
  if (t.day && (t.day === due || (t.day !== t.autoDue && t.day !== t.due))) return next;
  // Tarih haftasından önceye çekildiyse iş de öne gelir, ileri atıldıysa bulunduğu haftada bekler. Haftası gelmiş ya da geçmiş iş zaten listededir.
  const now = weekOf(today), early = due && t.week && t.week > now && weekOf(due) < t.week;
  return { ...next, day: null, week: early ? (weekOf(due) > now ? weekOf(due) : now) : t.week };
}

/** Rafa kaldırılan projenin kayıtları durur, planda görünmez. */
export const shelved = (s: State, projectId: Id | null) => !!s.projects[projectId ?? '']?.archivedAt;

/** İşin görüneceği gün. Gün belirtilmediyse son günüdür: son günü bugün olan iş “Haftanın diğer işleri”nde kalmaz, Bugün’dedir. */
export const dayOf = (t: Pick<Task, 'day' | 'due'>): Day | null => t.day ?? t.due;
/** Günü kaldırılınca o günden çıkar mı? Son günü o gün olan iş, günü kaldırılsa da oradadır. */
export const canLeave = (t: Pick<Task, 'day' | 'due'>, day: Day) => t.day === day && t.due !== day;
/** İşin bugünkü listede bulunduğu yer. */
export const groupOf = (t: PlannedTask, today: Day) => (!t.week ? 'none' : t.late ? 'late' : dayOf(t) === today ? 'day' : 'pool');
/** Grubun içindeki öncelik: önce teslimler tarih sırasıyla, sonra bir güne konanlar, en son esnek işler. */
const rankOf = (t: Pick<Task, 'day' | 'due'>) => t.due ?? (t.day ? `8 ${t.day}` : '9');
/**
 * Yeni ya da yeri değişen işin grubundaki ilk yeri: hangi işin önüne geçeceği. Eşit öncelikte üste gelir, boş grupta en baştadır.
 * Kullanıcının elle dizdiği sıra düzeltilmez, iş en az çelişkiyle araya girer. `moved` birlikte yer değiştirenlerdir.
 */
export function firstPlace(tasks: readonly Task[], moved: readonly Pick<Task, 'id' | 'week' | 'day' | 'due'>[], today: Day): Id | null {
  const rows = tasks.filter((t) => !moved.some((m) => m.id === t.id)).sort(byPos), views = moved.map((m) => planned({ ...m, doneAt: null } as Task, today));
  const group = groupOf(views[0]!, today), mine = views.map(rankOf).sort()[0]!;
  const near = group === 'none' ? [] : rows.map((t) => planned(t, today)).filter((t) => !t.doneAt && groupOf(t, today) === group), last = near.at(-1)?.id;
  // Önümde durması gereken her iş 2, arkamda durması gereken 2, eşitim ise 1 çelişkidir.
  let cost = 0, best = 0, place = 0;
  near.forEach((t, i) => {
    const his = rankOf(t);
    cost += his < mine ? -2 : his > mine ? 2 : 1;
    if (cost <= best) [best, place] = [cost, i + 1];
  });
  if (!near.length) return rows[0]?.id ?? null;
  return near[place]?.id ?? rows[rows.findIndex((t) => t.id === last) + 1]?.id ?? null;
}

export function planView(s: State, day: Day, today: Day): PlanView {
  const week = weekOf(day);
  const rows = Object.values(s.tasks).filter((t) => !shelved(s, t.projectId)).map((t) => planned(t, today))
    .filter((t) => t.week === week).sort(byPos);
  const open = rows.filter((t) => !t.doneAt), rest = open.filter((t) => dayOf(t) !== day);
  return {
    open,
    late: rest.filter((t) => t.late),
    day: open.filter((t) => dayOf(t) === day),
    pool: rest.filter((t) => !t.late),
    done: rows.filter((t) => t.doneAt).sort((a, b) => b.doneAt! - a.doneAt!),
  };
}

/** Haftalık listenin dışında kalan açık işler. Her iş tek grupta, bir kez durur. */
export interface OtherTasks {
  /** Gelecek haftalara konanlar, yakın hafta önce. */
  ahead: PlannedTask[];
  /** Haftası belli olmayanlar. Haftası belli, günü esnek olan plansız sayılmaz. */
  loose: PlannedTask[];
  /** Bu haftanın son günü olmayan işleri. Tarihini Asistan’ın koydukları zaten haftalık listededir, burada yinelenmez. */
  undated: PlannedTask[];
}
export function otherTasks(s: State, today: Day): OtherTasks {
  const now = weekOf(today), open = Object.values(s.tasks).filter((t) => !t.doneAt && !shelved(s, t.projectId)).map((t) => planned(t, today)).sort(byPos);
  const when = (t: PlannedTask) => t.day ?? t.due ?? addDays(t.week!, SUNDAY);
  return {
    ahead: open.filter((t) => t.week && t.week > now).sort((a, b) => a.week!.localeCompare(b.week!) || when(a).localeCompare(when(b))),
    loose: open.filter((t) => !t.week).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9')),
    undated: open.filter((t) => t.week === now && !t.due && !t.autoDue),
  };
}

/** Listede bir arada duran işler: aynı başlığın görevleri ya da başlığı olmayan tek bir görev. */
export interface Block { section: Section | null; tasks: PlannedTask[] }
/** Aynı başlığın görevleri, ilkinin bulunduğu yerde tek blokta toplanır. */
export function blocks(s: State, tasks: readonly PlannedTask[]): Block[] {
  const out: Block[] = [], known = new Map<Id, Block>();
  for (const t of tasks) {
    const section = s.sections[t.sectionId ?? ''] ?? null, there = section && known.get(section.id);
    if (there) there.tasks.push(t);
    else {
      const block: Block = { section, tasks: [t] };
      out.push(block);
      if (section) known.set(section.id, block);
    }
  }
  return out;
}
const FEW = 3;
/** Gecikenler çoksa ilk üç dört iş görünür, kalanı istenince açılır: bugünün işleri aşağıda kaybolmaz. Blok bölünmez, bir tek iş için de düğme konmaz. */
export function foremost(list: readonly Block[]): { top: readonly Block[]; more: number } {
  const size = (b: Block) => b.tasks.length, total = list.reduce((sum, b) => sum + size(b), 0);
  let shown = 0, end = 0;
  while (end < list.length && (!end || (shown < FEW && shown + size(list[end]!) <= FEW + 1))) shown += size(list[end++]!);
  return total - shown > 1 ? { top: list.slice(0, end), more: total - shown } : { top: list, more: 0 };
}
/**
 * Bir satır yukarı ya da aşağı: bloğun içinde görev, kenarında bloğun tamamı yer değiştirir.
 * Aşağı inmek, alttakini üste almaktır. Böylece bloğun yeri kaymaz.
 */
export function stepped(list: readonly Block[], id: Id, step: 1 | -1): { id: Id; before: Id } | null {
  const b = list.findIndex((x) => x.tasks.some((t) => t.id === id)), tasks = list[b]?.tasks ?? [], i = tasks.findIndex((t) => t.id === id);
  const inside = tasks[i + step], [mine, other] = inside ? [tasks[i], inside] : [tasks[0], list[b + step]?.tasks[0]];
  if (!mine || !other) return null;
  return step < 0 ? { id: mine.id, before: other.id } : { id: other.id, before: mine.id };
}

/**
 * Sürüklenenin `target` satırına bırakılınca gideceği yer. Satır boşsa listenin sonudur.
 * Blok bölünmez: uyan iş başlığa katılır, uymayan bloğun önüne geçer, bloktan çıkamayan satır bloğu yanında götürür.
 */
export function landing(list: readonly Block[], cargo: { ids: readonly Id[]; projectId: Id | null }, target: Id | null): { ids: Id[]; before: Id | null; sectionId?: Id } | null {
  const ids = [...cargo.ids], holds = (b: Block, id: Id | null) => b.tasks.some((t) => t.id === id);
  if (target && ids.includes(target)) return null;
  const home = list.find((b) => holds(b, ids[0]!)), block = list.find((b) => holds(b, target)), section = block?.section;
  if (block && block === home) return { ids, before: target };
  const fits = section && block.tasks.length > 1 && (!cargo.projectId || cargo.projectId === section.projectId);
  if (fits && ids.length === 1) return { ids, before: target, sectionId: section.id };
  return { ids: home?.section ? home.tasks.map((t) => t.id) : ids, before: block?.tasks[0]!.id ?? null };
}

/** Günün henüz katılınmamış toplantıları, görev listesinde de bekler. Geçen haftalarınki sorulmaz. */
export const toAttend = (s: State, day: Day, today: Day): Occurrence[] =>
  weekOf(day) < weekOf(today) ? [] : meetingsOn(s, day).filter((m) => !attended(m));
/** Günün haftasında katılınan toplantılar. */
export const attendedIn = (s: State, day: Day): Occurrence[] => meetingsBetween(s, weekOf(day), addDays(weekOf(day), 6)).filter(attended);

export function progress(t: Pick<Task, 'steps'>) {
  const all = allSteps(t);
  return { done: all.filter((x) => x.doneAt).length, total: all.length };
}
export const nextStep = (t: Pick<Task, 'steps'>) => allSteps(t).find((x) => !x.doneAt);

export const openWaits = (s: State) =>
  Object.values(s.waits).filter((w) => !w.doneAt && !shelved(s, w.projectId)).sort((a, b) => a.since - b.since);
/** Bu hafta yanıtı gelenler, hafta sonuna kadar altta görünür. */
export const answeredWaits = (s: State, today: Day) =>
  Object.values(s.waits).filter((w) => w.doneAt && w.doneAt >= instant(weekOf(today)) && !shelved(s, w.projectId));
export function focused(s: State): Task | undefined {
  const t = s.tasks[s.app.app!.focus ?? ''];
  return t && !t.doneAt ? t : undefined;
}

/** Bu kadar gündür dokunulmayan iş eskidir. Son günü yaklaşan ya da yeni geçen yine de güncel sayılır. */
const RECENT = 30, SOON = 14, LATE = 7;
/** Önerinin dayandığı bilginin zamanı: işin GitLab’daki son değişikliği ya da yapay zekânın onu bulduğu an. */
export const offeredAt = (x: Suggestion) => (x.link ? (x.link.at ?? 0) : x.createdAt);
/** Onay bekleyen iş önerileri, en son değişen önce. Eskiler ayrılır, kendiliğinden gösterilmez. */
export interface Offers {
  fresh: Suggestion[]; old: Suggestion[];
  /** Kullanıcının geçtikleri. Silinmez, istenince geri gelir. */
  skipped: Suggestion[];
}
export function offers(s: State, today: Day): Offers {
  const isFresh = (x: Suggestion) =>
    dayAt(offeredAt(x)) >= addDays(today, -RECENT) || (!!x.due && x.due >= addDays(today, -LATE) && x.due <= addDays(today, SOON));
  // Aynı gün değişenlerde yeni açılan önce gelir. Toplu bir düzenleme eski işleri öne çıkarmasın.
  const all = Object.values(s.suggestions).filter((x) => x.kind === 'task' && x.state !== 'taken' && !shelved(s, x.projectId))
    .sort((a, b) => dayAt(offeredAt(b)).localeCompare(dayAt(offeredAt(a))) || b.createdAt - a.createdAt);
  const open = all.filter((x) => x.state === 'open');
  return { fresh: open.filter(isFresh), old: open.filter((x) => !isFresh(x)), skipped: all.filter((x) => x.state === 'skipped') };
}

/** Teslimi verilen günler arasında olan açık işler. */
export const dueBetween = (s: State, from: Day, to: Day) =>
  Object.values(s.tasks).filter((t) => !t.doneAt && t.due && t.due >= from && t.due <= to && !shelved(s, t.projectId))
    .sort((a, b) => a.due!.localeCompare(b.due!) || a.pos - b.pos);

/** Projede sıradaki iş: önce bu haftanın planı, sonra planlanmamışlar. */
export function nextTask(s: State, projectId: Id, today: Day): PlannedTask | undefined {
  const open = Object.values(s.tasks).filter((t) => t.projectId === projectId && !t.doneAt).map((t) => planned(t, today));
  const rank = (t: PlannedTask) => (t.day === today ? 0 : t.week === weekOf(today) ? 1 : t.week ? 2 : 3);
  return open.sort((a, b) => rank(a) - rank(b) || a.pos - b.pos)[0];
}
