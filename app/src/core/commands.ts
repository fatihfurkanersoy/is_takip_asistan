import { addDays, dayName, fmtFar, fmtRange, instant, isDay, weekOf, type Day } from './dates.ts';
import {
  allSteps, byPos, COLORS, Draft, ICONS, same,
  type Change, type ChatLink, type DayKind, type Id, type IssueLink, type ProjectIcon, type Repeat, type State, type StepGroup, type TableName, type Tables, type Task, type WorkEntry, type WorkLink, type WorkSource,
} from './model.ts';
import { inviteDay, moveSeries, occursOn, meetingSign } from './calendar.ts';
import { freshColor, freshIcon } from './color.ts';
import { linkedTo, linkKey, placeOffers, rivalsOf, sameIssue, sameName, splitTitle, taskIssue } from './gitlab.ts';
import { firstPlace, groupOf, planned, withDue } from './plan.ts';
import { MESSAGE_MAX, messageLink, messageName } from './rocket.ts';
import { capitalize, clean, cleanLines, fold } from './text.ts';
import { claimPool, isBacked, minutesOf, partners, placeWorks, reshare, spread, takeIn, tie } from './time-sync.ts';
import { gapOf, signOf } from './time-view.ts';
import { wikiAddress } from './wiki.ts';
import { hoursProblem, joinNotes, shortSpan, spanProblem, WORK_NOTE_MAX } from './work.ts';
import { bottom, newWork, top, worksOn, type WorkFields } from './work-rows.ts';

/** Kullanıcıya olduğu gibi gösterilebilecek ret nedeni. */
export class Refusal extends Error {
  override name = 'Refusal';
}
/** Kaynak mesajlardaki gün, saat ve yer. */
export type ChatSource = Pick<ChatLink, 'day' | 'start' | 'end' | 'place'>;
export interface Context { now: number; today: Day; id(): Id }

export type Command =
  | { type: 'project.add'; name: string; color: string; icon: ProjectIcon }
  | { type: 'project.edit'; id: Id; name?: string; color?: string; icon?: ProjectIcon; labels?: string[]; repos?: string[]; wiki?: string | null }
  /** GitLab işlerinin başlığının önündeki ad bu projenin olur. */
  | { type: 'project.label'; id: Id; label: string }
  /** Önizlemede seçilen satırlar, tek işlemde. Bu adda proje varsa ya da etiket zaten eşlenmişse ikincisi açılmaz. */
  | { type: 'project.import'; rows: { name: string; label: string | null; projectId: Id | null }[] }
  | { type: 'project.note'; id: Id; text: string }
  | { type: 'project.move'; id: Id; before: Id | null }
  | { type: 'project.archive'; id: Id; archived: boolean }
  | { type: 'project.remove'; id: Id }
  | { type: 'section.add'; projectId: Id; title: string }
  | { type: 'section.rename'; id: Id; title: string }
  | { type: 'section.move'; id: Id; before: Id | null }
  /** Başlığı bir GitLab işine bağlar. Boşsa bağı kaldırır. */
  | { type: 'section.link'; id: Id; link: IssueLink | null }
  /** Görevle aynı adı taşıyan başka GitLab işleri. `offer` verilirse yalnız bu görev ona bağlanır, yoksa şimdiki bağ durur. Görünen öbür işler bir daha sorulmaz. */
  | { type: 'task.match'; id: Id; offer: Id | null }
  | { type: 'section.remove'; id: Id }
  | {
      type: 'task.add'; title: string; projectId: Id | null; sectionId?: Id | null; week?: Day | null; day?: Day | null;
      /** Boş da olsa verilen son gün kullanıcınındır, GitLab’daki teslim onun yerine geçmez. */
      due?: Day | null; link?: IssueLink | null; steps?: StepGroup[]; before?: Id | null;
      /** Kullanıcı tarih vermediyse Asistan’ın koyduğu gün. Son gün verildiyse geçersizdir. */
      autoDue?: Day | null;
      /** Görevle birlikte açılacak başlık. Projede bu adda başlık varsa o kullanılır. */
      newSection?: string;
    }
  | {
      type: 'task.edit'; id: Id; title?: string; projectId?: Id | null; sectionId?: Id | null; due?: Day | null; link?: IssueLink | null;
      newSection?: string;
    }
  | {
      type: 'task.plan'; id: Id; week?: Day | null; day?: Day | null; before?: Id | null;
      /** Bırakıldığı yerdeki başlık. Verilmezse görevin başlığı değişmez. */
      sectionId?: Id | null;
      /** Birlikte taşınan görevler, sırasıyla: başlığın tamamı. */
      along?: Id[];
    }
  /** Projenin içinde: görevi başlığa koyar ya da başlıktan çıkarır, planına dokunmaz. */
  | { type: 'task.move'; id: Id; sectionId: Id | null; before?: Id | null }
  | { type: 'task.done'; id: Id; done: boolean }
  | { type: 'task.memo'; id: Id; text: string }
  | { type: 'task.remove'; id: Id }
  | { type: 'day.clear'; day: Day }
  | { type: 'group.add'; id: Id; title: string }
  | { type: 'group.rename'; id: Id; group: Id; title: string }
  | { type: 'group.remove'; id: Id; group: Id }
  | { type: 'step.add'; id: Id; group: Id | null; titles: string[] }
  | { type: 'step.edit'; id: Id; step: Id; title: string }
  | { type: 'step.done'; id: Id; step: Id; done: boolean }
  | { type: 'step.remove'; id: Id; step: Id }
  | { type: 'wait.add'; title: string; projectId: Id | null; since?: Day }
  | { type: 'wait.edit'; id: Id; title?: string; projectId?: Id | null; since?: Day }
  | { type: 'wait.done'; id: Id; done: boolean }
  | { type: 'wait.remove'; id: Id }
  | {
      type: 'meeting.add'; title: string; projectId: Id | null; day: Day; start: number; duration: number;
      repeat?: Repeat | null; until?: Day | null; place?: string | null;
    }
  | {
      type: 'meeting.edit'; id: Id; title?: string; projectId?: Id | null; day?: Day; start?: number; duration?: number;
      repeat?: Repeat | null; until?: Day | null; place?: string | null;
      /** Tekrarlanan toplantıda üzerinde işlem yapılan gün. */
      from?: Day; only?: boolean;
    }
  | { type: 'meeting.remove'; id: Id; from?: Day; only?: boolean }
  /** Toplantının bir gününe katıldım de ya da vazgeç. */
  | { type: 'meeting.attend'; id: Id; day: Day; done: boolean }
  /** Toplantının notu her zaman toplantının projesindedir. */
  | { type: 'note.add'; projectId?: Id | null; meetingId?: Id | null; day: Day; title?: string; text: string }
  | { type: 'note.edit'; id: Id; title?: string; text?: string; day?: Day }
  | { type: 'note.remove'; id: Id }
  /** Nottan seçilen işler. Hafta verilmezse bu haftaya, boşsa yalnız projeye eklenir. */
  | { type: 'note.tasks'; id: Id; tasks: { title: string; due: Day | null }[]; sectionId?: Id | null; week?: Day | null }
  | { type: 'message.add'; projectId: Id; text: string; author: string; day: Day; ref: string | null }
  | { type: 'message.remove'; id: Id }
  | { type: 'focus.set'; id: Id | null }
  | {
      type: 'suggestion.take'; id: Id; projectId?: Id | null;
      /** Bırakıldığı başlık, gün ve sıra. Haftası boş verilirse yalnız projeye eklenir. */
      sectionId?: Id | null; week?: Day | null; day?: Day | null; before?: Id | null;
    }
  | { type: 'suggestion.skip'; id: Id }
  | { type: 'suggestion.back'; id: Id }
  /**
   * Görevi bitirir ve çalışılan günün günlüğüne yazar. İkisi tek işlemdir. Süre bilinmiyorsa boş verilir.
   * `link` kullanıcının seçtiği GitLab işidir. Görev ya da başlığı zaten bir işe bağlıysa satıra o yazılır.
   */
  | { type: 'work.finish'; id: Id; day: Day; minutes: number | null; link?: WorkLink | null }
  /** Görevin o günkü toplam süresi. Görev açık kalır, odak ve plan değişmez. */
  | { type: 'work.log'; id: Id; day: Day; minutes: number | null; link?: WorkLink | null }
  /** Toplantının `from` günündeki tekrarı için kayıt. Toplantı başka gün yapıldıysa `day` o gündür. */
  | { type: 'work.meet'; id: Id; from: Day; day?: Day; minutes: number | null }
  | {
      type: 'work.add'; day: Day; title: string; minutes?: number | null; projectId?: Id | null; taskId?: Id | null; link?: WorkLink | null; note?: string;
      merge?: Merge; mergedNote?: string;
    }
  /** Yalnız verilen alanlar değişir. `marked` GitLab kutusudur, birlikte değişen yeni süreyle işaretlenir. */
  | {
      type: 'work.edit'; id: Id; day?: Day; title?: string; minutes?: number | null; projectId?: Id | null; taskId?: Id | null; link?: WorkLink | null; note?: string;
      marked?: boolean; merge?: Merge; mergedNote?: string;
    }
  /** Seçilen kayıtların GitLab işi. Birkaç günün kaydı tek işlemde bağlanır; tarihleri, süreleri ve kutuları değişmez. */
  /** `unmark`: bağlanmadan tiklenmiş kayıtlar. Süreleri GitLab’a hiç gitmediği için tikleri bağlanınca kalkar. */
  | { type: 'work.link'; ids: Id[]; link: WorkLink | null; unmark?: Id[] }
  /** “Bu çalışmayı GitLab’a girdim” kutusu. O andaki süre de saklanır. GitLab’a bir şey göndermez, gönderen time-send.ts’tir. */
  | { type: 'work.mark'; id: Id; done: boolean }
  | { type: 'work.remove'; id: Id }
  /** GitLab’da kaydı olan satırı günlükten kaldırır. GitLab’daki durur, eşitleme onu yeniden eklemez. */
  | { type: 'work.hide'; id: Id }
  | { type: 'work.unhide'; id: Id }
  /** “Eşleştir”: GitLab’daki kayıt bu satırındır. Eksi düzeltme satırın süresinden düşer. */
  | { type: 'time.match'; log: Id; entry: Id }
  /** “Ayrı çalışma”: kayıt günlüğe kendi satırıyla eklenir. */
  | { type: 'time.apart'; log: Id }
  /** “Böyle kalsın”: fark durur, uyarı sayılmaz. Satır ya da GitLab kaydı verilir. */
  | { type: 'time.leave'; id: Id }
  /** Birkaç satırın dağıtılmamış ortak süresi bu satırındır. */
  | { type: 'time.claim'; entry: Id }
  /** Başka günlerin kaydını da almış satır, GitLab’daki günlerine ayrılır. */
  | { type: 'time.spread'; entry: Id }
  /** Rocket.Chat’teki işi görev, not ya da toplantı yapar ve kaynağına bağlar. İkisi tek işlemdir, birlikte geri alınır. Aynı iş ikinci kez eklenmez. */
  | { type: 'chat.accept'; ref: Id; version: string; source: ChatSource; make: Extract<Command, { type: 'task.add' | 'note.add' | 'meeting.add' }> }
  /** Konuşma var olan görevin kaynağı olur. Görevin adı, tarihi, GitLab bağı ve süreleri durur. */
  | { type: 'chat.bind'; ref: Id; version: string; source: ChatSource; task: Id }
  /**
   * Kaynakta gün, saat ya da yer değişti: yalnız verilen alanlar yazılır, kullanıcının değiştirdiği ad ve proje durur.
   * Tekrarlanan toplantıda `only` zorunludur: yalnız davetin günü ya da bütün seri. `seen` onaylanan kaydın o anki hâlidir (`meetingSign`).
   */
  | { type: 'chat.update'; ref: Id; version: string; source: ChatSource; day?: Day; start?: number; duration?: number; place?: string | null; only?: boolean; seen?: string }
  /** “Mevcut saati koru”. Kaynak boşsa iptal görülmüş ve kayıt tutulmuştur. */
  | { type: 'chat.keep'; ref: Id; version: string; source: ChatSource | null }
  /** İptal edilen toplantının kaydını, kullanıcı onaylayınca kaldırır. */
  | { type: 'chat.drop'; ref: Id; version: string; only?: boolean; seen?: string }
  /** Günün mesaisi. Verilmeyen saatler olduğu gibi kalır. Türü boş verilirse mesai kaydı silinir, işleri durur. */
  | { type: 'work.day'; day: Day; kind: DayKind | null; start?: number | null; end?: number | null; rest?: number | null };

/**
 * Görevin o gün zaten kaydı varsa kullanıcının seçimi: süreler toplansın ya da yenisi yazılsın.
 * İki satırın notu da kalır. Birlikte sığmıyorlarsa kullanıcının düzenlediği hâli `mergedNote` ile gelir.
 */
export type Merge = 'add' | 'replace';

export interface Result {
  changes: Change[];
  /** Geçmişte görünen açıklama ve ilgili kaydın adı. */
  text: string; about: string;
  /** Doluysa ekranda “Geri al” ile gösterilir. */
  notice: string | null;
  undoable: boolean;
  /** Komutun oluşturduğu kayıt. */
  created: Id | null;
}
type Outcome = { text: string; about?: string; quiet?: boolean; undoable?: boolean; created?: Id };
type Of<T extends Command['type']> = Extract<Command, { type: T }>;
type Handlers = { [T in Command['type']]: (d: Draft, c: Of<T>, ctx: Context) => Outcome };

const KINDS: readonly unknown[] = ['work', 'leave', 'holiday'] satisfies DayKind[];
const REPEATS: readonly unknown[] = ['weekdays', 'weekly', 'biweekly', 'monthly'] satisfies Repeat[];

function need<K extends TableName>(d: Draft, t: K, id: Id): Tables[K] {
  const row = typeof id === 'string' ? d.get(t, id) : undefined;
  if (!row) throw new Refusal('Bu kayıt artık yok.');
  return row;
}
function titled(text: unknown, max = 200) {
  const title = typeof text === 'string' ? clean(text, max) : '';
  if (!title) throw new Refusal('Bir başlık yaz.');
  return title;
}
function dated(day: unknown): Day {
  if (!isDay(day)) throw new Refusal('Geçerli bir tarih seç.');
  return day;
}
const datedOrNull = (day: Day | null | undefined) => (day == null ? null : dated(day));
const projectOrNull = (d: Draft, id: Id | null | undefined) => (id == null ? null : need(d, 'projects', id).id);
function sectionIn(d: Draft, id: Id | null | undefined, projectId: Id | null) {
  if (id == null) return null;
  return need(d, 'sections', id).projectId === projectId ? id : null;
}
function sectionNamed(d: Draft, text: string, projectId: Id | null, ctx: Context) {
  const title = clean(text, 80);
  if (!title || !projectId) return null;
  const there = d.all('sections').find((x) => x.projectId === projectId && fold(x.title) === fold(title));
  if (there) return there.id;
  const id = ctx.id();
  d.put('sections', { id, projectId, title, pos: bottom(d.all('sections')), link: null });
  return id;
}

/** `before` kaydının hemen önüne düşen sıra değeri. Boşsa en sona koyar. */
function place(d: Draft, t: 'tasks' | 'projects' | 'sections', id: Id, before: Id | null): number {
  const rows: { id: Id; pos: number }[] = d.all(t).filter((r) => r.id !== id).sort(byPos);
  if (before === null) return bottom(rows);
  const i = rows.findIndex((r) => r.id === before);
  if (i < 0) throw new Refusal('Bu kayıt artık yok.');
  const high = rows[i]!.pos, low = i ? rows[i - 1]!.pos : high - 2, middle = (low + high) / 2;
  if (middle > low && middle < high) return middle;
  // Aradaki sayılar tükendi: hepsini yeniden sırala.
  rows.forEach((r, k) => d.patch(t, r.id, { pos: k * 2 }));
  return i * 2 - 1;
}
const NOTE_MAX = 20_000;
function noteText(text: unknown) {
  const lines = typeof text === 'string' ? cleanLines(text) : '';
  if (!lines) throw new Refusal('Bir not yaz.');
  if (lines.length > NOTE_MAX) throw new Refusal('Not çok uzun. En çok 20.000 harf sığar.');
  return lines;
}
/** Toplantının notları. `day` verilirse yalnız o gününküler. */
const notesOf = (d: Draft, meetingId: Id, day?: Day) => d.all('notes').filter((n) => n.meetingId === meetingId && (!day || n.day === day));
const placed = (text: string | null | undefined) => clean(text ?? '', 120) || null;
/** Görevi başlığa koyar. Başka projenin başlığıysa görev o projeye geçer. */
function putIn(d: Draft, id: Id, sectionId: Id | null) {
  const s = sectionId === null ? null : need(d, 'sections', sectionId);
  d.patch('tasks', id, s ? { sectionId: s.id, projectId: s.projectId } : { sectionId: null });
}
const offersOf = (d: Draft, link: IssueLink | null) => (link ? d.all('suggestions').filter((x) => x.kind === 'task' && sameIssue(x.link, link)) : []);
/** Elle bağlanan işin önerisi kalkar. */
function claim(d: Draft, link: IssueLink | null) {
  for (const x of offersOf(d, link)) d.patch('suggestions', x.id, { state: 'taken' });
}
/** Görevin istemediği işler: kaldırılan ve geçilenler eklenir, yeniden seçilen çıkar. */
function declining(t: Task, dropped: (WorkLink | null)[], chosen: WorkLink | null) {
  const keep = chosen && linkKey(chosen), all = new Set([...(t.declined ?? []), ...dropped.flatMap((l) => (l ? [linkKey(l)] : []))]);
  const list = [...all].filter((x) => x !== keep);
  return list.length ? list : null;
}
/** Bağı kaldırılan iş başka kayda bağlı değilse yeniden önerilir. Görevi silinen iş ise geçilmiş sayılır. */
function release(d: Draft, link: IssueLink | null, state: 'open' | 'skipped' = 'open') {
  if ([...d.all('tasks'), ...d.all('sections')].some((x) => sameIssue(x.link, link))) return;
  for (const x of offersOf(d, link)) if (x.state === 'taken') d.patch('suggestions', x.id, { state });
}
const releaseFocus = (d: Draft, gone: (taskId: Id) => boolean) => {
  const focus = d.get('app', 'app')!.focus;
  if (focus && gone(focus)) d.patch('app', 'app', { focus: null });
};
function editSteps(d: Draft, id: Id, change: (groups: StepGroup[]) => StepGroup[]) {
  const t = need(d, 'tasks', id);
  d.patch('tasks', id, { steps: change(t.steps) });
}
function needGroup(d: Draft, id: Id, group: Id) {
  const g = need(d, 'tasks', id).steps.find((x) => x.id === group);
  if (!g) throw new Refusal('Bu başlık artık yok.');
  return g;
}
function needStep(d: Draft, id: Id, step: Id) {
  const s = allSteps(need(d, 'tasks', id)).find((x) => x.id === step);
  if (!s) throw new Refusal('Bu adım artık yok.');
  return s;
}
function checkTime(start: number, duration: number) {
  if (!Number.isInteger(start) || start < 0 || start > 1439) throw new Refusal('Geçerli bir saat seç.');
  if (!Number.isInteger(duration) || duration < 5 || duration > 1440) throw new Refusal('Süre 5 dakika ile 24 saat arasında olmalı.');
}
function checkRepeat(repeat: unknown) {
  if (repeat != null && !REPEATS.includes(repeat)) throw new Refusal('Bu tekrar seçeneği bilinmiyor.');
}
function uniqueName(d: Draft, name: string, self: Id | null) {
  if (d.all('projects').some((p) => p.id !== self && fold(p.name) === fold(name))) throw new Refusal('Bu adda bir proje zaten var.');
}
/** Ad tek projenindir. İkisinde birden dursa işin hangisine ait olduğu yine bilinemezdi. */
function moveLabel(d: Draft, id: Id, label: string) {
  for (const x of d.all('projects')) if (x.labels.some((l) => sameName(l, label))) d.patch('projects', x.id, { labels: x.labels.filter((l) => !sameName(l, label)) });
  d.patch('projects', id, { labels: [...need(d, 'projects', id).labels, label] });
}
const color = (c: unknown) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : COLORS[0]);
const icon = (i: ProjectIcon): ProjectIcon => (ICONS.includes(i) ? i : 'layers');
const words = (list: string[]) => [...new Set(list.map((x) => clean(x, 200)).filter(Boolean))];
const sinceOf = (day: Day | undefined, ctx: Context) =>
  day === undefined ? undefined : Math.min(ctx.now, instant(dated(day), 12 * 60));
const lower = (s: string) => s.toLocaleLowerCase('tr-TR');

/** Yanlış yazılan yıl (0026 gibi) da çalışılan gün sayılmaz. */
export const FIRST_DAY: Day = '2000-01-01';
function worked(day: unknown, ctx: Context): Day {
  if (dated(day) < FIRST_DAY) throw new Refusal('Geçerli bir tarih seç.');
  if (dated(day) > ctx.today) throw new Refusal('Gelecek bir güne çalışma yazılamaz.');
  return dated(day);
}
function spent(minutes: number | null): number | null {
  const problem = spanProblem(minutes);
  if (problem) throw new Refusal(problem);
  return minutes;
}
const projectOf = (d: Draft, id: Id | null | undefined) => ({ projectId: projectOrNull(d, id), projectName: d.get('projects', id ?? null)?.name ?? null });
const bare = (link: WorkLink | null | undefined): WorkLink | null => (link ? { project: link.project, iid: link.iid, url: link.url } : null);
/** Uzun not kesilmez, geri çevrilir: kaydedilmeyen metni geri al da getiremez. */
function workNote(text: string | undefined) {
  const note = clean(text ?? '');
  if (note.length > WORK_NOTE_MAX) throw new Refusal(`Not çok uzun. En çok ${WORK_NOTE_MAX} harf sığar.`);
  return note;
}
const worksOfMeeting = (d: Draft, meetingId: Id, day?: Day) => d.all('workEntries').filter((e) => e.meetingId === meetingId && (!day || e.meetingDay === day));
/** Bu toplantının Chat’teki davetleri. */
const invitesOf = (d: Draft, meetingId: Id) => d.all('chatLinks').filter((x) => x.kind === 'meeting' && x.record === meetingId);
/** Tekrarlanan toplantıda yalnız davetin günü mü, bütün seri mi? Seçim yoksa ya da kayıt onaylandığı andan beri değiştiyse hiçbir şey yapılmaz. */
function oneOrAll(d: Draft, link: ChatLink, c: { only?: boolean; seen?: string }): { from?: Day; only?: boolean } {
  const m = need(d, 'meetings', link.record), from = inviteDay(m, link);
  if (c.seen !== undefined && c.seen !== meetingSign(m)) throw new Refusal('Takvimdeki toplantı bu arada değişti. Son hâline bakıp yeniden dene.');
  if (!m.repeat) return {};
  if (c.only === undefined) throw new Refusal('Bu toplantı tekrarlanıyor. Yalnız o günü mü, bütün seriyi mi değiştireceğini seç.');
  if (!from) throw new Refusal('Bu davetin günü artık seride yok.');
  return { from, only: c.only };
}
/** Görevin o gündeki başka satırı. Bir görevin bir günde en çok bir satırı olur. */
const twinOf = (d: Draft, e: Pick<WorkEntry, 'id' | 'taskId' | 'day'>) => d.all('workEntries').find((x) => x.taskId && x.taskId === e.taskId && x.day === e.day && x.id !== e.id);
const spanOr = (minutes: number | null) => (minutes === null ? 'süresiz' : shortSpan(minutes));

/** GitLab kutusu: işaretlenince o andaki süre de saklanır. Süresi değişmemiş işaretin tarihi yenilenmez. */
function boxed(e: WorkEntry, done: boolean | undefined, ctx: Context): Partial<WorkEntry> {
  const minutes = isBacked(e) ? e.source!.minutes : e.minutes;
  if (done === undefined || (done && e.markedAt !== null && e.markedMinutes === minutes && !e.source?.gone && !e.source?.half)) return {};
  // Karşılığı bulunamamış işaret kalkınca ya da yenilenince o arayış da biter. GitLab’daki kayıt ise bilinmeye devam eder.
  const lost = e.source && !isBacked(e) && { source: null };
  return done ? { markedAt: ctx.now, markedMinutes: minutes, ...lost } : { markedAt: null, markedMinutes: null, ...lost };
}
/** Günü ya da işi değişen satırın GitLab’daki karşılığı eski yerindedir. Yeri unutulmaz, karşılığı olmayan işaret ise yeniden aranır. */
function sourced(e: WorkEntry, next: Pick<WorkEntry, 'day' | 'link'>): Pick<WorkEntry, 'source'> {
  const { source } = e, moved = next.day !== e.day;
  if (!source || (!moved && next.link?.iid === e.link?.iid && next.link?.url === e.link?.url)) return { source };
  if (!isBacked(e)) return { source: null };
  const { late, ...rest } = source;
  return { source: { ...rest, ...(late && !moved && { late }), ...(rest.iid === undefined && e.link && { iid: e.link.iid }) } };
}
/** Görevden ya da toplantıdan gelen kayıt: o günün satırı varsa yalnız süresi değişir, yoksa günün başına yeni satır eklenir. */
function writeWork(d: Draft, ctx: Context, there: WorkEntry | undefined, fields: WorkFields) {
  const { day, minutes } = fields, when = fmtFar(day, ctx.today);
  if (!there) {
    const e = newWork(d, ctx, { ...fields, pos: top(worksOn(d, day)) });
    d.put('workEntries', e);
    return { id: e.id, text: `${when} günlüğüne ${minutes === null ? 'süresiz' : shortSpan(minutes)} eklendi.` };
  }
  if (there.minutes === minutes && there.day === day) return { id: there.id, text: `${when} kaydı aynı kaldı, ${spanOr(minutes)}.` };
  d.patch('workEntries', there.id, { minutes, updatedAt: ctx.now, ...(there.day !== day && { day, pos: top(worksOn(d, day)), ...sourced(there, { ...there, day }) }) });
  return { id: there.id, text: `${when} kaydı güncellendi, ${spanOr(there.minutes)} → ${spanOr(minutes)}.` };
}
function logTask(d: Draft, ctx: Context, t: Task, c: { day: Day; minutes: number | null; link?: WorkLink | null }) {
  const day = worked(c.day, ctx), there = worksOn(d, day).find((e) => e.taskId === t.id), own = bare(taskIssue(d, t)), link = own ?? bare(c.link);
  const done = writeWork(d, ctx, there, { day, title: t.title, minutes: spent(c.minutes), taskId: t.id, ...projectOf(d, t.projectId), link });
  // Seçilen iş yalnız günlüğe yazılır, görev bağsız kalır. Satırın kendi işi varsa o durur.
  if (own || !link || there?.link) return done;
  if (there) d.patch('workEntries', there.id, { link, updatedAt: ctx.now, ...sourced(there, { day: there.day, link }) });
  return { ...done, text: `${done.text} #${link.iid} bağlandı.` };
}
/** Birleşen iki satırın GitLab’daki kayıtlarını artık tek satır taşır, hiçbiri yeniden alınmaz. Başka gündeki kayıt o günün doğrulanmış süresi sayılmaz (`strayOf`). */
function bothSources(a: WorkSource | null, b: WorkSource | null): WorkSource | null {
  const [one, two] = [a, b].filter((x) => x?.ids.length) as [WorkSource?, WorkSource?];
  if (!one || !two || one.site !== two.site) return one ?? a ?? b;
  const { calm: _, half: __, pool: ___, ...rest } = one;
  return { ...rest, ids: [...new Set([...one.ids, ...two.ids])], minutes: one.minutes + two.minutes };
}
/** Aynı görevin aynı gündeki iki satırı birleşir. GitLab’a girildiği söylenen süreler de toplanır, girilen saat ikinci kez istenmez. */
function mergeWork(d: Draft, ctx: Context, into: WorkEntry, e: WorkEntry, edited: Partial<WorkEntry>, { merge, mergedNote }: { merge?: Merge; mergedNote?: string }) {
  const adding = merge === 'add', marked = [into, e].filter((x) => x.markedAt !== null), both = joinNotes(into.note, e.note);
  if (mergedNote === undefined && both.length > WORK_NOTE_MAX) throw new Refusal(`İki not birlikte ${both.length} harf, en çok ${WORK_NOTE_MAX} harf sığar. Önce birini kısalt.`);
  if (adding && (into.minutes === null || e.minutes === null)) throw new Refusal('Süresi bilinmeyen kayıt toplanamaz.');
  const minutes = adding ? spent(into.minutes! + e.minutes!) : e.minutes, one = into.markedAt === null ? e : into, source = bothSources(into.source, e.source);
  d.patch('workEntries', into.id, {
    ...edited, minutes, note: mergedNote === undefined ? both : workNote(mergedNote), source, updatedAt: ctx.now,
    ...(source?.ids.length
      ? { markedAt: marked.length ? Math.max(...marked.map((x) => x.markedAt!)) : null, markedMinutes: marked.length ? source.minutes : null }
      : adding
      ? {
          markedAt: marked.length ? Math.max(...marked.map((x) => x.markedAt!)) : null,
          markedMinutes: marked.length && marked.every((x) => x.markedMinutes !== null) ? marked.reduce((sum, x) => sum + x.markedMinutes!, 0) : null,
        }
      : { markedAt: one.markedAt, markedMinutes: one.markedMinutes }),
  });
  d.remove('workEntries', e.id);
  if (into.source?.pool || e.source?.pool) reshare(d, ctx, into.id);
  return { text: `${fmtFar(into.day, ctx.today)} kaydı güncellendi, ${spanOr(into.minutes)} → ${spanOr(minutes)}.`, about: edited.title ?? into.title, created: into.id };
}
/** Henüz hiçbir satıra bağlanmamış süre kaydı. */
function freeLog(d: Draft, id: Id) {
  const t = need(d, 'timeLogs', id);
  if ([...d.all('workEntries'), ...d.all('hiddenWorks')].some((e) => e.source?.site === t.site && e.source.ids.includes(t.no))) throw new Refusal('Bu süre zaten eşleşmiş.');
  return t;
}
const already = (e: WorkEntry, ctx: Context) => new Refusal(`Bu görevin ${fmtFar(e.day, ctx.today)} günü için ${e.minutes === null ? 'süresiz' : `${shortSpan(e.minutes)} süreli`} kaydı var.`);

const sourceOf = ({ day, start, end, place }: ChatSource): ChatSource => ({ day: datedOrNull(day), start, end, place: placed(place) });

const handlers: Handlers = {
  'project.add'(d, c, ctx) {
    const name = titled(c.name, 60);
    uniqueName(d, name, null);
    const id = ctx.id();
    d.put('projects', {
      id, name, color: color(c.color), icon: icon(c.icon), pos: bottom(d.all('projects')), note: null, labels: [], repos: [],
      wiki: null, archivedAt: null, createdAt: ctx.now,
    });
    placeOffers(d);
    placeWorks(d);
    return { text: 'Proje eklendi', about: name, created: id };
  },
  'project.edit'(d, c) {
    const p = need(d, 'projects', c.id), next = { ...p };
    if (c.name !== undefined) uniqueName(d, (next.name = titled(c.name, 60)), p.id);
    if (c.color !== undefined) next.color = color(c.color);
    if (c.icon !== undefined) next.icon = icon(c.icon);
    if (c.labels !== undefined) next.labels = words(c.labels);
    if (c.repos !== undefined) next.repos = words(c.repos);
    if (c.wiki !== undefined) next.wiki = c.wiki?.trim() ? wikiAddress(c.wiki) : null;
    if (c.wiki?.trim() && !next.wiki) throw new Refusal('Wiki’nin adresini tarayıcıdan ya da Obsidian’dan kopyala.');
    d.put('projects', next);
    placeOffers(d);
    placeWorks(d);
    return { text: 'Proje güncellendi', about: next.name };
  },
  'project.label'(d, c) {
    const p = need(d, 'projects', c.id), label = titled(c.label, 60);
    moveLabel(d, p.id, label);
    placeOffers(d);
    placeWorks(d);
    return { text: `“${label}” bundan sonra ${p.name} projesi sayılacak` };
  },
  'project.import'(d, c, ctx) {
    if (!c.rows?.length) throw new Refusal('Önce bir satır seç.');
    let added = 0, tied = 0;
    for (const row of c.rows) {
      const all = d.all('projects'), name = titled(row.name, 60), label = row.label === null ? '' : clean(row.label, 200);
      const owner = all.find((p) => p.labels.some((l) => label && sameName(l, label)));
      if (owner && (row.projectId === null || row.projectId === owner.id)) continue;
      let id = row.projectId === null ? (all.find((p) => fold(p.name) === fold(name))?.id ?? null) : need(d, 'projects', row.projectId).id;
      if (!id) {
        id = ctx.id();
        added++;
        d.put('projects', {
          id, name, color: freshColor(all.map((p) => p.color)), icon: freshIcon(all.map((p) => p.icon)), pos: bottom(all), note: null, labels: [], repos: [],
          wiki: null, archivedAt: null, createdAt: ctx.now,
        });
      } else if (label) tied++;
      if (label) moveLabel(d, id, label);
    }
    placeOffers(d);
    placeWorks(d);
    const parts = [...(added ? [`${added} proje eklendi`] : []), ...(tied ? [`${tied} etiket var olan projeye bağlandı`] : [])];
    return { text: parts.length ? `${parts.join(', ')}.` : 'Bu projeler zaten vardı, bir şey değişmedi.' };
  },
  'project.note'(d, c, ctx) {
    const p = need(d, 'projects', c.id), text = clean(c.text, 200);
    d.patch('projects', p.id, { note: text ? { text, at: ctx.now } : null });
    return { text: 'Son durum güncellendi', about: p.name };
  },
  'project.move'(d, c) {
    const p = need(d, 'projects', c.id);
    d.patch('projects', p.id, { pos: place(d, 'projects', p.id, c.before) });
    return { text: 'Proje sırası değişti', about: p.name, quiet: true };
  },
  'project.archive'(d, c, ctx) {
    const p = need(d, 'projects', c.id);
    d.patch('projects', p.id, { archivedAt: c.archived ? ctx.now : null });
    if (c.archived) releaseFocus(d, (id) => d.get('tasks', id)?.projectId === p.id);
    return { text: c.archived ? 'Proje rafa kaldırıldı' : 'Proje raftan indirildi', about: p.name };
  },
  'project.remove'(d, c) {
    const p = need(d, 'projects', c.id);
    releaseFocus(d, (id) => d.get('tasks', id)?.projectId === p.id);
    for (const t of ['tasks', 'sections', 'waits', 'meetings', 'messages', 'notes', 'suggestions', 'activities'] as const) {
      for (const row of d.all(t)) if (row.projectId === p.id) d.remove(t, row.id);
    }
    // Harcanan süre projeyle birlikte gitmez, günlükte projenin adıyla kalır.
    for (const e of d.all('workEntries')) if (e.projectId === p.id) d.patch('workEntries', e.id, { projectId: null, projectName: p.name });
    d.remove('projects', p.id);
    return { text: 'Proje silindi', about: p.name };
  },

  'section.add'(d, c, ctx) {
    const p = need(d, 'projects', c.projectId), title = titled(c.title, 80), id = ctx.id();
    d.put('sections', { id, projectId: p.id, title, pos: bottom(d.all('sections')), link: null });
    return { text: 'Başlık eklendi', about: title, quiet: true, created: id };
  },
  'section.rename'(d, c) {
    need(d, 'sections', c.id);
    const title = titled(c.title, 80);
    d.patch('sections', c.id, { title });
    return { text: 'Başlık değişti', about: title, quiet: true };
  },
  'section.move'(d, c) {
    const s = need(d, 'sections', c.id);
    d.patch('sections', s.id, { pos: place(d, 'sections', s.id, c.before) });
    return { text: 'Başlık sırası değişti', about: s.title, quiet: true };
  },
  'section.remove'(d, c) {
    const s = need(d, 'sections', c.id);
    for (const t of d.all('tasks')) if (t.sectionId === s.id) d.patch('tasks', t.id, { sectionId: null });
    d.remove('sections', s.id);
    release(d, s.link);
    return { text: 'Başlık silindi, görevler projede duruyor.', about: s.title };
  },
  'section.link'(d, c) {
    const s = need(d, 'sections', c.id);
    d.patch('sections', s.id, { link: c.link });
    claim(d, c.link);
    release(d, s.link);
    return { text: c.link ? `Başlık #${c.link.iid} işine bağlandı` : 'Başlığın GitLab bağı kaldırıldı', about: s.title };
  },

  'task.add'(d, c, ctx) {
    const title = titled(c.title), id = ctx.id(), now = weekOf(ctx.today);
    const projectId = projectOrNull(d, c.projectId), day = datedOrNull(c.day), due = datedOrNull(c.due);
    const week = day ? weekOf(day) : c.week === null ? null : c.week === undefined ? now : weekOf(dated(c.week));
    d.put('tasks', {
      id, projectId, sectionId: c.newSection ? sectionNamed(d, c.newSection, projectId, ctx) : sectionIn(d, c.sectionId, projectId), title, week, day, due, dueSetAt: c.due === undefined ? null : ctx.now,
      autoDue: due ? null : datedOrNull(c.autoDue), doneAt: null,
      pos: place(d, 'tasks', id, c.before === undefined ? firstPlace(d.all('tasks'), [{ id, week, day, due }], ctx.today) : c.before), memo: null, steps: c.steps ?? [], link: c.link ?? null, declined: null,
      createdAt: ctx.now,
    });
    claim(d, c.link ?? null);
    return { text: week ? 'Hafta planına eklendi' : 'Projeye eklendi', about: title, created: id };
  },
  'task.edit'(d, c, ctx) {
    const t = need(d, 'tasks', c.id), due = c.due === undefined ? t.due : datedOrNull(c.due), next = due === t.due ? { ...t } : { ...withDue(t, due, ctx.today), dueSetAt: ctx.now };
    if (c.title !== undefined) next.title = titled(c.title);
    if (c.projectId !== undefined) next.projectId = projectOrNull(d, c.projectId);
    next.sectionId = sectionIn(d, c.sectionId === undefined ? t.sectionId : c.sectionId, next.projectId);
    if (c.newSection) next.sectionId = sectionNamed(d, c.newSection, next.projectId, ctx);
    if (c.link !== undefined) Object.assign(next, { link: c.link, declined: declining(t, [t.link], c.link) });
    // Son günü değişen açık iş, grubunda yeni tarihinin yerine geçer.
    if (due !== t.due && t.week && !t.doneAt) next.pos = place(d, 'tasks', t.id, firstPlace(d.all('tasks'), [next], ctx.today));
    d.put('tasks', next);
    if (c.link !== undefined) {
      claim(d, c.link);
      release(d, t.link);
    }
    return { text: 'Görev güncellendi', about: next.title };
  },
  'task.match'(d, c, ctx) {
    const t = need(d, 'tasks', c.id), issues = rivalsOf([t], d.all('suggestions'), Object.fromEntries(d.all('sections').map((x) => [x.id, x])))[0]?.issues ?? [], picked = issues.find((x) => x.id === c.offer)?.link ?? null;
    if (c.offer && !picked) throw new Refusal('Bu iş artık önerilmiyor.');
    const declined = declining(t, [...issues.map((x) => x.link), ...(picked ? [t.link] : [])], picked);
    d.put('tasks', { ...(picked ? linkedTo(t, picked, ctx.today) : t), declined });
    if (picked) {
      claim(d, picked);
      release(d, t.link);
    }
    return { text: picked ? `Görev #${picked.iid} işine bağlandı` : 'Bağ değişmedi, bu iş bir daha sorulmayacak', about: t.title };
  },
  'task.plan'(d, c, ctx) {
    const t = need(d, 'tasks', c.id), now = weekOf(ctx.today), old = planned(t, ctx.today);
    const all = c.along?.length ? c.along.map((id) => need(d, 'tasks', id)) : [t];
    if (all.some((x) => x.doneAt)) throw new Refusal('Biten işi önce yeniden aç.');
    let { week, day } = old;
    if (c.day) {
      day = dated(c.day);
      week = weekOf(day);
    } else if (c.week !== undefined) {
      week = c.week === null ? null : weekOf(dated(c.week));
      day = null;
    } else if (c.day === null) {
      day = null;
      week ??= now;
    }
    // Başka gruba geçen işin yeri belirtilmediyse orada teslimine göre yerleşir. Aynı grupta kalan, elle konduğu yerde durur.
    const to = all.map((x) => ({ ...x, week, day })), moves = c.day !== undefined || c.week !== undefined, group = (x: Task) => groupOf(planned(x, ctx.today), ctx.today);
    const before = c.before === undefined && moves && week && group(to[0]!) !== group(t) ? firstPlace(d.all('tasks'), to, ctx.today) : c.before;
    for (const { id, day: was } of all) {
      // Yalnız sırası değişen işin haftası yeniden yazılmaz, kaç haftadır devrettiği unutulmaz. Kullanıcı güne koyduysa gün artık onundur.
      if (moves) d.patch('tasks', id, { week, day, ...(day && day !== was && { autoDue: null }) });
      if (c.sectionId !== undefined) putIn(d, id, c.sectionId);
      if (before !== undefined) d.patch('tasks', id, { pos: place(d, 'tasks', id, before) });
    }

    let text = 'Hafta planı güncellendi';
    if (day && day !== old.day) text = `${all.length > 1 ? `${all.length} iş` : 'İş'} ${lower(dayName(day))} gününe alındı.`;
    else if (week === null && old.week) text = 'Plandan çıkarıldı, projede duruyor.';
    else if (week !== null && week !== old.week) {
      text = week === now ? 'Bu haftaya eklendi'
        : week === addDays(now, 7) ? 'Gelecek haftaya bırakıldı.' : `${fmtRange(week)} haftasına alındı.`;
    } else if (!day && old.day) text = week === now ? 'İş bu haftada kaldı, günü kaldırıldı.' : 'İş haftasında kaldı, günü kaldırıldı.';
    return { text, about: all.length > 1 ? (d.get('sections', t.sectionId)?.title ?? t.title) : t.title };
  },
  'task.move'(d, c) {
    const t = need(d, 'tasks', c.id);
    putIn(d, t.id, c.sectionId);
    if (c.before !== undefined) d.patch('tasks', t.id, { pos: place(d, 'tasks', t.id, c.before) });
    if (t.sectionId === c.sectionId) return { text: 'Görev sırası değişti', about: t.title, quiet: true };
    return { text: c.sectionId === null ? 'Başlıktan çıkarıldı' : `“${need(d, 'sections', c.sectionId).title}” başlığına alındı`, about: t.title };
  },
  'task.done'(d, c, ctx) {
    const t = need(d, 'tasks', c.id);
    if (!c.done) {
      d.patch('tasks', t.id, { doneAt: null });
      return { text: 'Yeniden açıldı', about: t.title };
    }
    const week = weekOf(ctx.today);
    d.patch('tasks', t.id, { doneAt: ctx.now, week, day: t.day && weekOf(t.day) === week ? t.day : null });
    releaseFocus(d, (id) => id === t.id);
    const left = allSteps(t).filter((s) => !s.doneAt).length;
    return { text: left ? `Görev tamamlandı, ${left} adım açık kaldı.` : 'Görev tamamlandı', about: t.title };
  },
  'task.memo'(d, c, ctx) {
    const t = need(d, 'tasks', c.id), text = clean(c.text, 200);
    d.patch('tasks', t.id, { memo: text ? { text, at: ctx.now } : null });
    return { text: 'Kaldığın yer yazıldı', about: t.title, quiet: true };
  },
  'task.remove'(d, c) {
    const t = need(d, 'tasks', c.id);
    releaseFocus(d, (id) => id === t.id);
    d.remove('tasks', t.id);
    if (!t.doneAt) release(d, t.link, 'skipped');
    return { text: 'Görev silindi', about: t.title };
  },
  'day.clear'(d, c, ctx) {
    const day = dated(c.day);
    const hits = d.all('tasks').filter((t) => !t.doneAt && planned(t, ctx.today).day === day && !d.get('projects', t.projectId)?.archivedAt);
    if (!hits.length) throw new Refusal('Bu günde boşaltılacak iş yok.');
    for (const t of hits) d.patch('tasks', t.id, { day: null });
    return { text: 'Görevler hafta listesine taşındı. Toplantılar değişmedi.', about: `${hits.length} iş` };
  },

  'group.add'(d, c, ctx) {
    const title = titled(c.title, 80), id = ctx.id();
    editSteps(d, c.id, (all) => [...all, { id, title, items: [] }]);
    return { text: 'Alt başlık eklendi', about: title, quiet: true, created: id };
  },
  'group.rename'(d, c) {
    const title = titled(c.title, 80);
    needGroup(d, c.id, c.group);
    editSteps(d, c.id, (all) => all.map((g) => (g.id === c.group ? { ...g, title } : g)));
    return { text: 'Alt başlık değişti', about: title, quiet: true };
  },
  'group.remove'(d, c) {
    const g = needGroup(d, c.id, c.group);
    editSteps(d, c.id, (all) => all.filter((x) => x.id !== c.group));
    return { text: g.items.length ? `Alt başlık ve ${g.items.length} adım silindi` : 'Alt başlık silindi', about: g.title };
  },
  'step.add'(d, c, ctx) {
    const titles = c.titles.map((x) => clean(x, 200)).filter(Boolean);
    if (!titles.length) throw new Refusal('Bir adım yaz.');
    if (c.group) needGroup(d, c.id, c.group);
    const items = titles.map((title) => ({ id: ctx.id(), title, doneAt: null }));
    editSteps(d, c.id, (all) =>
      c.group
        ? all.map((g) => (g.id === c.group ? { ...g, items: [...g.items, ...items] } : g))
        : [...all, { id: ctx.id(), title: 'Adımlar', items }]);
    return { text: titles.length > 1 ? `${titles.length} adım eklendi` : 'Adım eklendi', about: titles[0]!, quiet: true };
  },
  'step.edit'(d, c) {
    const title = titled(c.title);
    needStep(d, c.id, c.step);
    editSteps(d, c.id, (all) => all.map((g) => ({ ...g, items: g.items.map((s) => (s.id === c.step ? { ...s, title } : s)) })));
    return { text: 'Adım değişti', about: title, quiet: true };
  },
  'step.done'(d, c, ctx) {
    const step = needStep(d, c.id, c.step), doneAt = c.done ? ctx.now : null;
    editSteps(d, c.id, (all) => all.map((g) => ({ ...g, items: g.items.map((s) => (s.id === c.step ? { ...s, doneAt } : s)) })));
    return { text: c.done ? 'Adım tamamlandı' : 'Adım yeniden açıldı', about: step.title, quiet: true };
  },
  'step.remove'(d, c) {
    const step = needStep(d, c.id, c.step);
    editSteps(d, c.id, (all) => all.map((g) => ({ ...g, items: g.items.filter((s) => s.id !== c.step) })));
    return { text: 'Adım silindi', about: step.title };
  },

  'wait.add'(d, c, ctx) {
    const title = titled(c.title), id = ctx.id();
    d.put('waits', { id, projectId: projectOrNull(d, c.projectId), title, since: sinceOf(c.since, ctx) ?? ctx.now, doneAt: null });
    return { text: 'Bekleyenlere eklendi', about: title, created: id };
  },
  'wait.edit'(d, c, ctx) {
    const w = need(d, 'waits', c.id), next = { ...w };
    if (c.title !== undefined) next.title = titled(c.title);
    if (c.projectId !== undefined) next.projectId = projectOrNull(d, c.projectId);
    next.since = sinceOf(c.since, ctx) ?? w.since;
    d.put('waits', next);
    return { text: 'Bekleyen güncellendi', about: next.title };
  },
  'wait.done'(d, c, ctx) {
    const w = need(d, 'waits', c.id);
    d.patch('waits', w.id, { doneAt: c.done ? ctx.now : null });
    return { text: c.done ? 'Yanıt alındı' : 'Yeniden açıldı', about: w.title };
  },
  'wait.remove'(d, c) {
    const w = need(d, 'waits', c.id);
    d.remove('waits', w.id);
    return { text: 'Bekleyen silindi', about: w.title };
  },

  'meeting.add'(d, c, ctx) {
    const title = titled(c.title), id = ctx.id(), day = dated(c.day), until = datedOrNull(c.until);
    checkTime(c.start, c.duration);
    checkRepeat(c.repeat);
    d.put('meetings', {
      id, projectId: projectOrNull(d, c.projectId), title, day, start: c.start, duration: c.duration, repeat: c.repeat ?? null,
      until: c.repeat ? until : null, skips: [], place: placed(c.place), attended: [], createdAt: ctx.now,
    });
    return { text: 'Toplantı eklendi', about: title, created: id };
  },
  'meeting.edit'(d, c, ctx) {
    const m = need(d, 'meetings', c.id), next = { ...m };
    if (c.title !== undefined) next.title = titled(c.title);
    if (c.projectId !== undefined) next.projectId = projectOrNull(d, c.projectId);
    if (c.start !== undefined) next.start = c.start;
    if (c.duration !== undefined) next.duration = c.duration;
    if (c.place !== undefined) next.place = placed(c.place);
    checkTime(next.start, next.duration);
    if (m.repeat && c.only) {
      const from = dated(c.from), day = dated(c.day ?? from), id = ctx.id(), went = m.attended?.includes(from);
      d.patch('meetings', m.id, { skips: [...m.skips, from], attended: (m.attended ?? []).filter((x) => x !== from) });
      d.put('meetings', { ...next, id, day, repeat: null, until: null, skips: [], attended: went ? [day] : [], createdAt: ctx.now });
      for (const n of notesOf(d, m.id, from)) d.patch('notes', n.id, { meetingId: id, projectId: next.projectId, day });
      for (const e of worksOfMeeting(d, m.id, from)) d.patch('workEntries', e.id, { meetingId: id, meetingDay: day });
      for (const x of invitesOf(d, m.id)) if (inviteDay(m, x) === from) d.patch('chatLinks', x.id, { record: id, spot: day });
      return { text: 'Yalnız bu toplantı güncellendi', about: next.title, created: id };
    }
    if (c.repeat !== undefined) checkRepeat((next.repeat = c.repeat));
    if (c.until !== undefined) next.until = datedOrNull(c.until);
    // Serinin bir gününü taşımak bütün seriyi taşır. Çalışmanın kendi günü değişmez.
    const from = m.repeat && c.from ? dated(c.from) : m.day, { at, ...moved } = moveSeries(m, next.repeat, from, dated(c.day ?? from));
    Object.assign(next, { ...moved, until: next.until === m.until ? moved.until : next.until });
    next.attended = [...new Set((m.attended ?? []).map(at).filter((day) => day !== null))].sort();
    for (const n of notesOf(d, m.id)) d.patch('notes', n.id, { projectId: next.projectId, day: at(n.day) ?? n.day });
    for (const e of worksOfMeeting(d, m.id)) {
      const day = at(e.meetingDay!);
      d.patch('workEntries', e.id, day ? { meetingDay: day } : { meetingId: null, meetingDay: null });
    }
    for (const x of invitesOf(d, m.id)) { const day = inviteDay(m, x); if (day) d.patch('chatLinks', x.id, { spot: at(day) ?? day }); }
    if (!next.repeat || (next.until && next.until < next.day)) next.until = null;
    d.put('meetings', next);
    return { text: 'Toplantı güncellendi', about: next.title };
  },
  'meeting.remove'(d, c) {
    const m = need(d, 'meetings', c.id), only = m.repeat && c.only;
    // Konuşulanlar toplantıyla birlikte silinmez, toplantının adıyla projede kalır.
    for (const n of notesOf(d, m.id, only ? dated(c.from) : undefined)) d.patch('notes', n.id, { meetingId: null, title: n.title || m.title });
    for (const e of worksOfMeeting(d, m.id, only ? dated(c.from) : undefined)) d.patch('workEntries', e.id, { meetingId: null, meetingDay: null });
    if (only) {
      d.patch('meetings', m.id, { skips: [...m.skips, dated(c.from)] });
      return { text: 'Yalnız bu toplantı silindi', about: m.title };
    }
    d.remove('meetings', m.id);
    return { text: m.repeat ? 'Tekrarlanan toplantı silindi' : 'Toplantı silindi', about: m.title };
  },
  'meeting.attend'(d, c) {
    const m = need(d, 'meetings', c.id), day = dated(c.day), others = (m.attended ?? []).filter((x) => x !== day);
    if (!occursOn(m, day)) throw new Refusal('Bu toplantı o gün yok.');
    d.patch('meetings', m.id, { attended: c.done ? [...others, day].sort() : others });
    return { text: c.done ? 'Toplantıya katıldın' : 'Katılım geri alındı', about: m.title };
  },

  'note.add'(d, c, ctx) {
    const m = c.meetingId ? need(d, 'meetings', c.meetingId) : null, id = ctx.id(), title = clean(c.title ?? '', 200);
    const projectId = m ? m.projectId : projectOrNull(d, c.projectId);
    d.put('notes', { id, projectId, meetingId: m?.id ?? null, day: dated(c.day), title, text: noteText(c.text), createdAt: ctx.now });
    return { text: 'Not kaydedildi', about: title || (m?.title ?? d.get('projects', projectId)?.name ?? ''), quiet: true, created: id };
  },
  'note.edit'(d, c) {
    const n = need(d, 'notes', c.id), next = { ...n };
    if (c.title !== undefined) next.title = clean(c.title, 200);
    if (c.text !== undefined) next.text = noteText(c.text);
    if (c.day !== undefined) next.day = dated(c.day);
    d.put('notes', next);
    return { text: 'Not güncellendi', about: next.title || (d.get('meetings', n.meetingId)?.title ?? ''), quiet: true };
  },
  'note.remove'(d, c) {
    const n = need(d, 'notes', c.id);
    d.remove('notes', n.id);
    return { text: 'Not silindi', about: n.title || (d.get('meetings', n.meetingId)?.title ?? '') };
  },
  'note.tasks'(d, c, ctx) {
    const n = need(d, 'notes', c.id), { sectionId, week } = c;
    if (!c.tasks.length) throw new Refusal('Önce bir iş seç.');
    // Yeni görev listenin başına girer. Sondan başlanınca seçildikleri sırayla dururlar.
    for (const { title, due } of c.tasks.toReversed()) handlers['task.add'](d, { type: 'task.add', title, projectId: n.projectId, sectionId, week, ...(due && { due }) }, ctx);
    return { text: `${c.tasks.length} görev eklendi`, about: n.title || (d.get('meetings', n.meetingId)?.title ?? '') };
  },

  'chat.accept'(d, c, ctx) {
    const kind = c.make.type === 'task.add' ? 'task' : c.make.type === 'note.add' ? 'note' : 'meeting', there = d.get('chatLinks', c.ref), table = { task: 'tasks', note: 'notes', meeting: 'meetings' } as const;
    if (there && d.get(table[there.kind], there.record)) return { text: 'Bu zaten eklenmiş', about: '', undoable: false, created: there.record };
    const make = handlers[c.make.type] as (d: Draft, make: Command, ctx: Context) => Outcome, done = make(d, c.make, ctx);
    d.put('chatLinks', { id: clean(c.ref, 300), kind, record: done.created!, ...sourceOf(c.source), spot: c.make.type === 'meeting.add' ? dated(c.make.day) : null, version: c.version, keptAt: null, createdAt: ctx.now });
    return { ...done, text: kind === 'task' ? 'Chat’teki iş Planım’a eklendi' : kind === 'note' ? 'Chat’teki bilgi proje notuna eklendi' : 'Chat’teki toplantı takvime eklendi', quiet: false };
  },
  'chat.bind'(d, c, ctx) {
    const t = need(d, 'tasks', c.task), there = d.get('chatLinks', c.ref);
    if (there && d.get(({ task: 'tasks', note: 'notes', meeting: 'meetings' } as const)[there.kind], there.record)) return { text: 'Bu zaten eklenmiş', about: '', undoable: false, created: there.record };
    d.put('chatLinks', { id: clean(c.ref, 300), kind: 'task', record: t.id, ...sourceOf(c.source), spot: null, version: c.version, keptAt: null, createdAt: ctx.now });
    return { text: 'Konuşma göreve bağlandı', about: t.title };
  },
  'chat.update'(d, c, ctx) {
    const link = need(d, 'chatLinks', c.ref);
    if (link.kind === 'note') throw new Refusal('Notun tarihi mesajdan değişmez.');
    const { day, start, duration, place } = c, within = link.kind === 'meeting' ? oneOrAll(d, link, c) : {};
    const done = link.kind === 'task' ? handlers['task.edit'](d, { type: 'task.edit', id: link.record, ...(day !== undefined && { due: day }) }, ctx)
      : handlers['meeting.edit'](d, { type: 'meeting.edit', id: link.record, ...within, ...(day !== undefined && { day }), ...(start !== undefined && { start }), ...(duration !== undefined && { duration }), ...(place !== undefined && { place }) }, ctx);
    d.patch('chatLinks', link.id, { ...sourceOf(c.source), version: c.version, keptAt: null });
    return { ...done, text: `${done.text}, Chat’teki son hâliyle` };
  },
  'chat.keep'(d, c, ctx) {
    const link = need(d, 'chatLinks', c.ref);
    d.patch('chatLinks', link.id, c.source ? { ...sourceOf(c.source), version: c.version } : { version: c.version, keptAt: ctx.now });
    return { text: 'Kaydın olduğu gibi kaldı', about: '' };
  },
  'chat.drop'(d, c, ctx) {
    const link = need(d, 'chatLinks', c.ref);
    if (link.kind !== 'meeting') throw new Refusal('Yalnız toplantı buradan kaldırılır.');
    const within = oneOrAll(d, link, c), done = handlers['meeting.remove'](d, { type: 'meeting.remove', id: link.record, ...within }, ctx);
    d.remove('chatLinks', link.id);
    return { ...done, text: within.only ? 'Yalnız iptal edilen gün takvimden kaldırıldı' : within.from ? 'Bütün seri takvimden kaldırıldı' : 'İptal edilen toplantı takvimden kaldırıldı' };
  },
  'message.add'(d, c, ctx) {
    const p = need(d, 'projects', c.projectId), id = ctx.id(), link = messageLink(c.ref ?? '');
    // Yalnız bağlantısı yapıştırılan mesajın metnini Rocket.Chat bağlantısı doldurur.
    const text = clean(c.text, MESSAGE_MAX);
    if (!text && !link) throw new Refusal('Mesajı ya da bağlantısını yapıştır.');
    const there = link && d.all('messages').find((m) => m.projectId === p.id && messageLink(m.ref ?? '')?.id === link.id);
    if (there) {
      if (there.text || !text) throw new Refusal('Bu mesaj bu projede zaten saklı.');
      d.patch('messages', there.id, { text, author: clean(c.author, 60), day: dated(c.day) });
      return { text: 'Mesajın metni yazıldı', about: clean(text, 40), created: there.id };
    }
    d.put('messages', {
      id, projectId: p.id, text, author: clean(c.author, 60), day: dated(c.day), ref: c.ref ? clean(c.ref, 500) : null, reader: null, createdAt: ctx.now,
    });
    return { text: 'Mesaj projeye bağlandı', about: p.name, created: id };
  },
  'message.remove'(d, c) {
    const m = need(d, 'messages', c.id);
    d.remove('messages', m.id);
    return { text: 'Mesaj kaldırıldı', about: clean(messageName(m), 40) };
  },

  'focus.set'(d, c) {
    const t = c.id === null ? null : need(d, 'tasks', c.id);
    if (t?.doneAt) throw new Refusal('Biten işe odaklanılamaz.');
    d.patch('app', 'app', { focus: c.id });
    return { text: t ? 'Odak seçildi' : 'Odak bırakıldı', about: t?.title, quiet: true, undoable: false };
  },

  'suggestion.take'(d, c, ctx) {
    const s = need(d, 'suggestions', c.id);
    d.patch('suggestions', s.id, { state: 'taken' });
    if (s.kind === 'done') return handlers['task.done'](d, { type: 'task.done', id: s.taskId!, done: true }, ctx);
    const into = c.sectionId == null ? null : need(d, 'sections', c.sectionId);
    const projectId = into ? into.projectId : c.projectId === undefined ? s.projectId : c.projectId;
    // Projesi bulunamayan işin projesini kullanıcı seçtiyse, başlığın önündeki ad o projeye bağlanır.
    const { prefix, rest } = s.source === 'gitlab' && !s.projectId && projectId ? splitTitle(s.title) : { prefix: null, rest: s.title };
    const added = handlers['task.add'](d, {
      type: 'task.add', title: prefix ? capitalize(rest) : s.title, projectId, sectionId: into?.id ?? null, due: s.due, link: s.link, steps: s.steps,
      day: c.day ?? null, ...(c.week !== undefined && { week: c.week }), ...(c.before !== undefined && { before: c.before }),
    }, ctx);
    // Öneriden alınan görevin son günü, kullanıcı değiştirene kadar GitLab’daki teslimi izler.
    d.patch('tasks', added.created!, { dueSetAt: null });
    if (!prefix) return added;
    const { text } = handlers['project.label'](d, { type: 'project.label', id: projectId!, label: prefix }, ctx);
    return { ...added, text: `Eklendi. ${text}` };
  },
  'suggestion.skip'(d, c) {
    const s = need(d, 'suggestions', c.id);
    d.patch('suggestions', s.id, { state: 'skipped' });
    return { text: 'Öneri geçildi', about: s.title };
  },
  'suggestion.back'(d, c) {
    const s = need(d, 'suggestions', c.id);
    d.patch('suggestions', s.id, { state: 'open' });
    return { text: 'Öneri geri geldi', about: s.title };
  },

  'work.finish'(d, c, ctx) {
    const t = need(d, 'tasks', c.id);
    if (t.doneAt) throw new Refusal('Bu görev zaten bitmiş.');
    const { id, text } = logTask(d, ctx, t, c), done = handlers['task.done'](d, { type: 'task.done', id: t.id, done: true }, ctx);
    // “GitLab’da kapandı, bitti mi?” sorusu da yanıtlanmış olur.
    for (const x of d.all('suggestions')) if (x.kind === 'done' && x.taskId === t.id && x.state === 'open') d.patch('suggestions', x.id, { state: 'taken' });
    return { text: `${done.text.replace(/\.$/, '')}. ${text}`, about: t.title, created: id };
  },
  'work.log'(d, c, ctx) {
    const t = need(d, 'tasks', c.id), { id, text } = logTask(d, ctx, t, c);
    return { text, about: t.title, created: id };
  },
  'work.meet'(d, c, ctx) {
    const m = need(d, 'meetings', c.id), from = dated(c.from), there = worksOfMeeting(d, m.id, from)[0];
    if (!there && !occursOn(m, from)) throw new Refusal('Bu toplantı o gün yok.');
    const { id, text } = writeWork(d, ctx, there, {
      day: worked(c.day ?? from, ctx), title: m.title, minutes: spent(c.minutes), meetingId: m.id, meetingDay: from, ...projectOf(d, m.projectId),
    });
    return { text, about: m.title, created: id };
  },
  'work.add'(d, c, ctx) {
    const day = worked(c.day, ctx), title = titled(c.title), e = newWork(d, ctx, {
      day, title, minutes: spent(c.minutes ?? null), ...projectOf(d, c.projectId), taskId: c.taskId == null ? null : need(d, 'tasks', c.taskId).id, link: bare(c.link), note: workNote(c.note),
    });
    const twin = twinOf(d, e);
    if (twin && !c.merge) throw already(twin, ctx);
    if (twin) return mergeWork(d, ctx, twin, e, {}, c);
    d.put('workEntries', e);
    return { text: `${fmtFar(day, ctx.today)} günlüğüne ${spanOr(e.minutes)} eklendi.`, about: title, quiet: true, created: e.id };
  },
  'work.edit'(d, c, ctx) {
    const e = need(d, 'workEntries', c.id), next: WorkEntry = {
      ...e, ...(c.title !== undefined && { title: titled(c.title) }), ...(c.day !== undefined && { day: worked(c.day, ctx) }),
      ...(c.minutes !== undefined && { minutes: spent(c.minutes) }), ...(c.projectId !== undefined && projectOf(d, c.projectId)),
      ...(c.taskId !== undefined && { taskId: c.taskId === null ? null : need(d, 'tasks', c.taskId).id }), ...(c.link !== undefined && { link: bare(c.link) }),
      ...(c.note !== undefined && { note: workNote(c.note) }),
    };
    Object.assign(next, sourced(e, next));
    Object.assign(next, boxed(next, c.marked, ctx));
    if (same(next, e)) return { text: 'Kayıt aynı kaldı', about: e.title, quiet: true, created: e.id };
    const twin = twinOf(d, next), moved = next.day !== e.day;
    if (twin && !c.merge) throw already(twin, ctx);
    if (twin) {
      const edited = Object.fromEntries((['title', 'projectId', 'projectName', 'link'] as const).filter((k) => !same(next[k], e[k])).map((k) => [k, next[k]]));
      const merged = mergeWork(d, ctx, twin, next, edited, c);
      d.patch('workEntries', twin.id, boxed(need(d, 'workEntries', twin.id), c.marked, ctx));
      return merged;
    }
    d.put('workEntries', { ...next, updatedAt: ctx.now, ...(moved && { pos: bottom(worksOn(d, next.day)) }) });
    if (next.source?.pool) reshare(d, ctx, e.id);
    if (moved) return { text: `${fmtFar(next.day, ctx.today)} gününe taşındı.`, about: next.title, created: e.id };
    const text = next.minutes === e.minutes ? 'Çalışma kaydı düzeltildi' : `Çalışma süresi ${spanOr(e.minutes)} → ${spanOr(next.minutes)}`;
    return { text, about: next.title, quiet: true, created: e.id };
  },
  'work.link'(d, c, ctx) {
    const all = [...new Set(c.ids)].map((id) => need(d, 'workEntries', id)), link = bare(c.link);
    if (!all.length) throw new Refusal('Önce bir kayıt seç.');
    for (const e of all) if (!same(e.link, link)) d.patch('workEntries', e.id, { link, updatedAt: ctx.now, ...sourced(e, { day: e.day, link }), ...(c.unmark?.includes(e.id) && boxed(e, false, ctx)) });
    return { text: link ? `#${link.iid} ${all.length > 1 ? `${all.length} kayda ` : ''}bağlandı` : 'GitLab bağlantısı kaldırıldı', about: all[0]!.title, quiet: true, created: all[0]!.id };
  },
  'work.mark'(d, c, ctx) {
    const e = need(d, 'workEntries', c.id);
    d.patch('workEntries', e.id, boxed(e, !!c.done, ctx));
    return { text: c.done ? 'GitLab’a girildi diye işaretlendi' : 'GitLab işareti kaldırıldı', about: e.title, quiet: true, created: e.id };
  },
  'work.remove'(d, c) {
    const e = need(d, 'workEntries', c.id);
    d.remove('workEntries', e.id);
    return { text: 'Çalışma kaydı silindi', about: e.title };
  },
  'work.hide'(d, c, ctx) {
    const e = need(d, 'workEntries', c.id);
    if (!isBacked(e)) throw new Refusal('GitLab’da kaydı olmayan satır gizlenmez, silinir.');
    d.remove('workEntries', e.id);
    d.put('hiddenWorks', { ...e, hiddenAt: ctx.now });
    return { text: 'Satır gizlendi', about: e.title };
  },
  'work.unhide'(d, c, ctx) {
    const { hiddenAt: _, ...e } = need(d, 'hiddenWorks', c.id), there = <T extends TableName>(t: T, id: Id | null) => (d.get(t, id) ? id : null);
    const taskId = there('tasks', e.taskId), meetingId = there('meetings', e.meetingId), twin = taskId && worksOn(d, e.day).some((x) => x.taskId === taskId);
    const met = meetingId && worksOfMeeting(d, meetingId, e.meetingDay!).length;
    d.remove('hiddenWorks', c.id);
    d.put('workEntries', { ...e, projectId: there('projects', e.projectId), taskId: twin ? null : taskId, ...(met || !meetingId ? { meetingId: null, meetingDay: null } : {}), updatedAt: ctx.now });
    return { text: `${fmtFar(e.day, ctx.today)} günlüğüne geri kondu`, about: e.title, created: e.id };
  },
  'time.match'(d, c, ctx) {
    const t = freeLog(d, c.log), e = need(d, 'workEntries', c.entry), was = isBacked(e) ? e.source!.minutes : 0;
    if (t.seconds < 0 && !was) throw new Refusal('Bu satırın GitLab’da kaydı yok, düzeltme ondan düşülemez.');
    const share = Math.max(0, was + (t.seconds < 0 ? Math.round(t.seconds / 60) : minutesOf([t]))), follows = t.seconds < 0 && !e.source!.own && e.minutes === was && share > 0;
    tie(d, ctx, e, [t], share);
    if (follows) d.patch('workEntries', e.id, { minutes: share, updatedAt: ctx.now });
    return { text: `#${t.iid} süresi eşleşti`, about: e.title, quiet: true, created: e.id };
  },
  'time.apart'(d, c, ctx) {
    const t = freeLog(d, c.log), day = worked(t.day, ctx);
    if (t.seconds < 0) throw new Refusal('Eksi düzeltme ayrı bir çalışma olamaz.');
    spent(minutesOf([t]));
    const e = takeIn(d, ctx, [t]);
    return { text: `${fmtFar(day, ctx.today)} günlüğüne ${spanOr(e.minutes)} eklendi`, about: e.title, quiet: true, created: e.id };
  },
  'time.leave'(d, c, ctx) {
    const t = d.get('timeLogs', c.id);
    if (t) {
      d.patch('timeLogs', t.id, { leftAt: ctx.now });
      return { text: `#${t.iid} süresi böyle kaldı`, about: t.summary || t.title, quiet: true };
    }
    const e = need(d, 'workEntries', c.id), gap = gapOf(e, Object.fromEntries(d.all('timeLogs').map((x) => [x.id, x])));
    // Ortak süre bütün satırlarının farkıdır, birlikte bırakılır.
    const rows = gap === 'pool' ? partners(d.all('workEntries').filter((x) => x.source?.pool && x.source.site === e.source!.site), (x) => x.source!.ids).find((g) => g.some((x) => x.id === e.id))! : [e];
    if (gap) for (const x of rows) d.patch('workEntries', x.id, { source: { ...x.source!, calm: signOf(x, gap) } });
    return { text: 'GitLab farkı böyle kaldı', about: e.title, quiet: true, created: e.id };
  },
  'time.claim'(d, c) {
    const e = need(d, 'workEntries', c.entry);
    if (!e.source?.pool) throw new Refusal('Bu satırın paylaştırılacak ortak süresi yok.');
    claimPool(d, e);
    return { text: 'GitLab’daki ortak süre bu çalışmaya yazıldı', about: e.title, quiet: true, created: e.id };
  },
  'time.spread'(d, c, ctx) {
    const e = need(d, 'workEntries', c.entry);
    if (!isBacked(e) || e.source!.pool) throw new Refusal('Bu satırın GitLab’daki günleri belli değil.');
    if (d.all('workEntries').some((x) => x.id !== e.id && x.source?.site === e.source!.site && x.source.ids.some((no) => e.source!.ids.includes(no)))) throw new Refusal('Bu satırın kaydı başka çalışmalarla ortak.');
    spread(d, ctx, e);
    return { text: 'Çalışma GitLab’daki günlerine ayrıldı', about: e.title, created: e.id };
  },
  'work.day'(d, c, ctx) {
    const day = worked(c.day, ctx), there = d.get('workDays', day), when = fmtFar(day, ctx.today);
    if (c.kind === null) {
      if (there) d.remove('workDays', day);
      return { text: `${when} mesaisi silindi`, about: '' };
    }
    if (!KINDS.includes(c.kind)) throw new Refusal('Günün türü bilinmiyor.');
    const { start = there?.start ?? null, end = there?.end ?? null, rest = there?.rest ?? null } = c;
    const hours = { start, end, rest: start === null && end === null ? null : rest }, problem = hoursProblem(hours);
    if (problem) throw new Refusal(problem);
    const next = { id: day, kind: c.kind, ...hours, updatedAt: ctx.now };
    if (!there || !same(next, { ...there, updatedAt: ctx.now })) d.put('workDays', next);
    if (c.kind === 'work') return { text: 'Mesai kaydedildi', about: when, quiet: true };
    // İzne çevrilen günün saatleri ve işleri silinmez. Bir şey gizleniyorsa söylenir.
    const kept = start !== null || end !== null || worksOn(d, day).length > 0;
    return { text: `${when} ${c.kind === 'leave' ? 'izinli' : 'tatil'} oldu${kept ? ', yazılanlar duruyor' : ''}.`, about: '', quiet: !kept };
  },
};

export function execute(state: State, command: Command, ctx: Context): Result {
  const d = new Draft(state);
  const handler = handlers[command?.type] as ((d: Draft, c: Command, ctx: Context) => Outcome) | undefined;
  if (!handler) throw new Refusal('Bu işlem bilinmiyor.');
  const { text, about = '', quiet = false, undoable = true, created = null } = handler(d, command, ctx);
  return { changes: d.changes(), text, about, notice: quiet ? null : text, undoable, created };
}
