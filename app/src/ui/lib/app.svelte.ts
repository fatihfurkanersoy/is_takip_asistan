import { tick } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';
import type { Asked } from '../../core/chat/ask.ts';
import { noQuery, type ChatQuery } from '../../core/chat/types.ts';
import { Refusal, type Command } from '../../core/commands.ts';
import { addDays, clock, dateOf, dayAt, daysInMonth, diffDays, fmtShort, makeDay, minutesAt, monthOf, weekOf, yearOf, type Day } from '../../core/dates.ts';
import { rivalsOf } from '../../core/gitlab.ts';
import { applyChanges, emptyState, type Change, type Id, type NotePage, type ProjectIcon, type State, type Suggestion, type Task } from '../../core/model.ts';
import { attendedIn, dayOf, focused, offers, planned, planView, toAttend } from '../../core/plan.ts';
import { noLink, noTimes, type BellView, type Place, type Push, type RunResult, type SetupStep, type Status, type TimesView, type UndoInfo } from '../../core/protocol.ts';
import { defaultSettings, type Settings, type SettingsPatch } from '../../core/settings.ts';
import type { Who } from '../../core/team.ts';
import { NEAR, periodOf, shiftPeriod, type Period, type Span } from '../../core/work-period.ts';
import { api } from './bridge.ts';
import type { IconName } from '../design/cizim.ts';
import { drag } from './drag.svelte.ts';

export type Nav = 'today' | 'projects' | 'calendar' | 'worklog' | 'gitlab' | 'chat' | 'history' | 'settings';
export type Kind = 'task' | 'meeting' | 'wait';
export interface Preset { projectId?: Id | null; day?: Day | null; week?: Day | null; start?: number; duration?: number; title?: string }
export type Dialog =
  | { type: 'search' }
  | { type: 'add'; kind: Kind; preset: Preset }
  /** `ask` görev formunda ilk yazılacak alanı söyler: yeni başlık ya da GitLab işi. */
  | { type: 'edit'; kind: Kind; id: Id; day: Day | null; ask?: 'heading' | 'issue' }
  /** `ask` verilirse not alanı yazmaya hazır açılır. */
  | { type: 'meeting'; id: Id; day: Day; ask?: 'note' }
  | { type: 'note'; projectId: Id }
  /** Projenin notu. Kimliği boşsa yenisi yazılır. */
  | { type: 'page'; id: Id | null; projectId: Id | null }
  | { type: 'project'; id: Id | null; name?: string }
  /** `ref` doluysa metni gelmeyen mesajın metni yazılır. */
  | { type: 'message'; projectId: Id; ref?: string };
/** `work` doluysa bildirimden günlükteki o satıra gidilir. `act` bildirimin kendi düğmesidir. */
export interface Notice {
  id: number; text: string; undo: boolean; warn: boolean; work: Id | null; act: { label: string; run: () => void } | null;
  /** Ekranda kalacağı süre. Verilmezse okunacak kadardır. */
  ms: number | null;
}
interface Say extends Partial<Omit<Notice, 'id' | 'text'>> {
  /** Uyarının neyle ilgili olduğu. Ekranda yazmaz, zilin geçmişinde yazar. */
  about?: string;
  /** Yalnız o anki formu ilgilendiren uyarı geçmişe yazılmaz. */
  keep?: boolean;
}

/** Görev ya da toplantı satırında açılan süre formu. Kaydedilene kadar hiçbir şey yazmaz. */
export interface Logging {
  id: Id;
  /** Toplantının hangi günkü tekrarı. Görevde boştur. */
  from: Day | null;
  /** Görev de bitecek mi, yoksa yalnız süresi mi yazılacak? */
  finish: boolean;
  /** Çalışılan gün. Görevin planlandığı günle ilgisi yoktur. */
  day: Day;
  /** Süre alanında yazan: “2h 15m”. */
  span: string;
}
/** Günlük ekranında görünen dönem ve süzgeç. */
export interface LogView {
  span: Span;
  /** Dönemin seçili günü. Boşsa bugündür, gece yarısı kendiliğinden ilerler. */
  at: Day | null;
  /** “Önceki günleri göster” ile eklenen dönemlerin sayısı. */
  more: number;
  /** Yalnız GitLab’a girilecek satırlar görünür. */
  waiting: boolean;
  /** Satırları kapatılmış günler. Toplamları değişmez, gün aranınca kendiliğinden açılır. */
  folded: readonly Day[];
  /** Günlüğün yerinde dışa aktarma açık. */
  exporting: boolean;
  /** Günlüğün yerinde istatistikler açık. Dönemi ayrıdır, kayıtlara dönünce günlükte kalınan yer değişmez. */
  stats: StatsView | null;
  /** Özetin yerinde “AI ile incele” açık. */
  review: LogReview | null;
  /** Dışa aktarma ya da istatistikler açılırken günlüğün kaydırıldığı yer. */
  top: number;
}
/** İncelenen kayıt ve açık sekme. Kayıt yoksa listeden seçilmesi beklenir. */
export interface LogReview { id: Id | null; tab: 'issue' | 'text' }
/** Ayarlar’ın içindeki yapay zekâ sayfaları. */
export type AiPage = 'home' | 'prompts' | 'memory' | 'log';
export type GitLabPage = 'projects' | 'labels' | 'hidden' | 'key';
export type StatsView = { span: Span; at: Day | null } | ({ span: 'range' } & Period);
export const LOG_START: LogView = { span: 'days', at: null, more: 0, waiting: false, folded: [], exporting: false, stats: null, review: null, top: 0 };
/** GitLab sekmesinde kalınan yer. Uygulama kapanınca unutulur; görünüm, kişiler, ölçek ve tarihsizler ekip için ayrıca saklanır. */
export interface TeamPlace {
  /** Hangi ekip için. Başka hesaba ya da projeye geçilince baştan başlar. */
  key: string;
  /** Çizelgenin sol kenarındaki gün. Boşsa bugünün çevresidir, gece yarısı kendiliğinden ilerler. */
  at: number | null;
  text: string; label: string | null; late: boolean;
  /** Daraltılmış kişiler. */
  shut: Who[];
  /** Sekmeden çıkarken sayfanın kaydırıldığı yer. */
  top: number;
}
export const TEAM_START: TeamPlace = { key: '', at: null, text: '', label: null, late: false, shut: [], top: 0 };
/** Chat’te açık kaynağın yeri: üst kart, bekleyenler, teslim çizgisi, tablo satırı, proje adı, arama sonucu ya da başka ekrandaki bir görevin kaynağı. */
export interface ChatSpot { at: 'card' | 'more' | 'date' | 'row' | 'head' | 'hit' | 'link'; /** İşin kimliği. Proje adından açıldıysa başlığın kimliği. */ id: string }
export type TunePage = 'rooms' | 'look' | 'care' | 'find' | 'dates' | 'data';
/** Chat’te kalınan yer. Program kapanınca unutulur, kayıtlı aramalar ve tercihler hesabın arşivindedir. */
export interface ChatPlace {
  /** Hesap değişince baştan başlar. */
  account: string;
  query: ChatQuery;
  /** Özetin yerinde sonuçlar duruyor. */
  finding: boolean; count: number;
  /** “AI ile bul” alanı açık, son soru ve anlaşılan koşullar. */
  asking: boolean; asked: { said: string; asked: Asked; problem: string | null } | null;
  open: ChatSpot | null;
  /** Dikkat isteyenlerin kalanı, diğer bekleyenler ve bütün tarihler açık mı? */
  late: boolean; more: boolean; dates: boolean;
  tune: TunePage | null;
  /** Özetin ve sonuçların kaydırıldığı yer. */
  top: number; findTop: number;
}
export const CHAT_START: ChatPlace = { account: '', query: noQuery, finding: false, count: 50, asking: false, asked: null, open: null, late: false, more: false, dates: false, tune: null, top: 0, findTop: 0 };
/** Bildiriminde “Günlükte gör” olan işlemler. */
const LOGS: readonly Command['type'][] = ['work.finish', 'work.log', 'work.meet', 'work.edit'];

export type MenuItem =
  | { icon: IconName; label: string; run: () => void; danger?: boolean }
  | { days: Day[]; current: Day | null; run: (day: Day) => void }
  | null;
export interface OpenMenu { x: number; y: number; items: MenuItem[]; label: string; from: HTMLElement | null }

/** Pencere tepside beklerken bırakılıp yeniden kurulunca aynı kalan alanlar. */
const KEPT = ['nav', 'projectId', 'picked', 'tab', 'zoom', 'showDone', 'allLate', 'allMine', 'allOffers', 'oldOffers', 'skippedOffers', 'month', 'log', 'gitlab', 'chat'] as const;
type View = Pick<Asistan, (typeof KEPT)[number]> & { scroll: number[] };
/** Sayfa ve Planım’ın kendi içinde kayan listesi. */
const scrollers = () => [...document.querySelectorAll('.scroll, .fitlist')];

/** Pencerenin tamamının paylaştığı durum. Kayıtlar ana süreçten gelir, burada yalnız gösterilir. */
class Asistan {
  ready = $state(false);
  state = $state.raw<State>(emptyState());
  settings = $state.raw<Settings>(defaultSettings);
  undoInfo = $state.raw<UndoInfo>({ undo: null, redo: null });
  demo = $state(false);
  info = $state.raw({ version: '', folder: '' });
  status = $state.raw<Status>({ platform: '', hotkey: 'off', backup: { last: null, failed: false }, textSize: 100, gitlab: noLink, rocket: noLink, ai: noLink, mirror: noLink });
  /** GitLab süre eşitlemesi ve üst çubuktaki zil. */
  times = $state.raw<TimesView>(noTimes);
  bell = $state.raw<BellView>({ items: [], seen: 0 });

  now = $state(Date.now());
  today = $derived(dayAt(this.now));

  nav = $state<Nav>('today');
  projectId = $state<Id | null>(null);
  /** Seçili gün. Boşsa “bugün” demektir, gece yarısı kendiliğinden ilerler. */
  picked = $state<Day | null>(null);
  day = $derived(this.picked ?? this.today);
  tab = $state<'tasks' | 'waits' | 'rest'>('tasks');
  /** Planım’da liste yerine odaktaki iş açık. */
  zoom = $state(false);
  entry = $state<string | null>(null);
  showDone = $state(false);
  /** Gecikenler çoksa hepsi açık mı? */
  allLate = $state(false);
  /** Planım’daki GitLab işlerinin tamamı açık. */
  allMine = $state(false);
  /** Üçten çok öneri varsa hepsi, uzun süredir değişmeyenler de açık mı? */
  allOffers = $state(false);
  oldOffers = $state(false);
  skippedOffers = $state(false);
  /** Takvim aylık açılır. Kullanıcı haftaya geçtiyse program kapanana kadar öyle kalır. */
  month = $state(true);
  log = $state.raw<LogView>(LOG_START);
  gitlab = $state.raw<TeamPlace>(TEAM_START);
  chat = $state.raw<ChatPlace>(CHAT_START);
  /** Ayarlar’da açık olan yapay zekâ sayfası. Boşsa ayarların kendisi görünür. */
  aiPage = $state<AiPage | null>(null);
  /** Ayarlar’da GitLab’ın açık olan sayfası. */
  gitlabPage = $state<GitLabPage | null>(null);
  /** İlk kurulumda kalınan adım. Doluyken Planım’ın yerinde kurulum durur. */
  setup = $state<SetupStep | null>(null);
  /** Açık süre formu. Aynı anda tek form açıktır. */
  logging = $state<Logging | null>(null);

  /** Aramadan gelinen satır. */
  flash = $state<Id | null>(null);

  dialog = $state.raw<Dialog | null>(null);
  notice = $state.raw<Notice | null>(null);
  menu = $state.raw<OpenMenu | null>(null);

  plan = $derived(planView(this.state, this.day, this.today));
  /** Seçili günün katılınacak toplantıları ve haftada katılınanlar. */
  meets = $derived(this.settings.meetings ? toAttend(this.state, this.day, this.today) : []);
  met = $derived(this.settings.meetings ? attendedIn(this.state, this.day) : []);
  /** Notu olan toplantı günleri. */
  noted = $derived(new Set(Object.values(this.state.notes).map((n) => `${n.meetingId} ${n.day}`)));
  focus = $derived(focused(this.state));
  offers = $derived(offers(this.state, this.today));
  /** Görev → GitLab’da kapandığı için sorulan “Bitti mi?”. */
  asks = $derived(new Map<Id | null, Suggestion>(Object.values(this.state.suggestions).filter((x) => x.kind === 'done' && x.state === 'open').map((x) => [x.taskId, x])));
  /** Görev → aynı adı taşıyan başka GitLab işleri. Bağ kendiliğinden değişmez, seçim satırdadır. */
  rivals = $derived(new Map(rivalsOf(Object.values(this.state.tasks), Object.values(this.state.suggestions), this.state.sections).map((r) => [r.task.id, r])));
  /** Eşleşen işleri açılmış görev. */
  rival = $state<Id | null>(null);
  /** Kullanıcı daha hiçbir şey eklemedi. */
  blank = $derived(!this.demo && (['projects', 'tasks', 'meetings', 'waits'] as const).every((t) => !Object.keys(this.state[t]).length));

  /** Kaydedilmemiş taslağı olan ekran. Ekran değişecekse önce sorar, `go` kullanıcı seçince çağrılır. */
  hold: ((go: () => void) => void) | null = null;

  #rev = 0;
  #shift = 0;
  #notices = 0;
  #opener: HTMLElement | null = null;

  async start() {
    window.asistan.on((event) => this.#receive(event));
    await this.#load();
    this.#clock();
    // Bilgisayar uykudan uyanınca zamanlayıcı geç kalabilir; pencereye dönünce saat hemen düzelir.
    addEventListener('focus', () => this.touch());
    document.addEventListener('visibilitychange', () => this.touch());
  }
  async #load() {
    const boot = await api.boot();
    this.#rev = boot.rev;
    this.#shift = boot.shift;
    this.state = boot.state;
    this.undoInfo = boot.undo;
    this.settings = boot.settings;
    this.demo = boot.demo;
    this.info = { version: boot.version, folder: boot.folder };
    this.status = boot.status;
    this.times = boot.times;
    this.bell = boot.bell;
    this.setup = boot.setup;
    this.touch();
    const view = boot.view as View | null;
    if (view) for (const key of KEPT) (this[key] as unknown) = view[key];
    // Ekibin işleri birazdan gelir, sayfayı o zaman kendi ekranı kaydırır.
    if (view?.nav === 'gitlab') this.gitlab = { ...this.gitlab, top: view.scroll[0] ?? 0 };
    if (view?.nav === 'chat') this.chat = { ...this.chat, [this.chat.finding ? 'findTop' : 'top']: view.scroll[0] ?? 0 };
    if (this.projectId && !this.state.projects[this.projectId]) this.projectId = null;
    this.ready = true;
    if (boot.place) this.#visit(boot.place);
    else if (view) void tick().then(() => scrollers().forEach((x, i) => (x.scrollTop = view.scroll[i] ?? 0)));
    if (boot.message) this.say(boot.message, { warn: true });
    else if (boot.updated) this.say(`Asistan ${boot.version} kuruldu. Kayıtların ve ayarların duruyor.`);
  }
  touch() {
    this.now = Date.now() + this.#shift;
  }
  /** Saat dakika başında ilerler. */
  #clock() {
    this.touch();
    setTimeout(() => this.#clock(), 60_000 - (this.now % 60_000) + 20);
  }

  #receive(event: Push) {
    if (event.type === 'changes') this.#accept(event.rev, event.changes, event.undo);
    else if (event.type === 'settings') this.settings = event.settings;
    else if (event.type === 'status') this.status = event.status;
    else if (event.type === 'times') this.times = event.view;
    else if (event.type === 'bell') this.bell = event.view;
    else if (event.type === 'place') this.#move(() => this.#visit(event.place));
    else if (event.type === 'rest') this.#rest();
    else if (event.type === 'reload') {
      this.reset();
      void this.#load();
    }
  }
  /** Pencere bir süredir gizli. Yeniden kurulunca aynen gelmeyecek bir şey açıksa yanıt verilmez, pencere bellekte kalır. */
  #rest() {
    const busy = this.dialog || this.entry || this.menu || drag.cargo || !['today', 'projects', 'calendar', 'worklog', 'gitlab', 'chat'].includes(this.nav) || this.hold
      || document.querySelector('form, .review, dialog[open], :popover-open') || (this.nav === 'projects' && document.querySelector('[aria-expanded=true]'));
    if (busy) return;
    const view = { ...Object.fromEntries(KEPT.map((key) => [key, this[key]])), scroll: scrollers().map((x) => x.scrollTop) };
    void api.rest(view).catch(() => {});
  }
  /** Hatırlatmadan ya da tepsiden gelinen toplantıyı takvimde açar. Hafta ya da ay, kullanıcı hangisinde bıraktıysa o görünür. */
  #visit({ day, meeting }: Place) {
    // Tek adımda değişir: ekran geçişi sonradan uygulansaydı açılan toplantıyı kapatırdı.
    this.nav = 'calendar';
    this.projectId = this.dialog = this.entry = this.logging = null;
    this.pick(day);
    if (meeting && this.state.meetings[meeting]) this.show({ type: 'meeting', id: meeting, day });
  }
  #accept(rev: number, changes: Change[], undo: UndoInfo) {
    if (rev <= this.#rev) return;
    // Araya giren bir değişiklik kaçtıysa durumu baştan al.
    if (rev > this.#rev + 1) return void this.#load();
    this.#rev = rev;
    this.touch();
    this.state = applyChanges(this.state, changes);
    this.undoInfo = undo;
    if (this.projectId && !this.state.projects[this.projectId]) this.projectId = null;
  }

  // İşlemler

  async #attempt(work: () => Promise<RunResult>, undoable: boolean, logs = false): Promise<RunResult | null> {
    try {
      const r = await work();
      this.#accept(r.rev, r.changes, r.undo);
      if (r.notice) this.say(r.notice, { undo: undoable && r.changes.length > 0, work: logs ? r.created : null });
      return r;
    } catch (error) {
      this.say(error instanceof Refusal ? error.message : 'Bir sorun oluştu, değişiklik kaydedilmedi.', { warn: true });
      return null;
    }
  }
  run(command: Command) {
    return this.#attempt(() => api.run(command), true, LOGS.includes(command.type));
  }
  undo() {
    return this.#attempt(() => api.undo(), false);
  }
  redo() {
    return this.#attempt(() => api.redo(), false);
  }
  rewind(entry: number) {
    return this.#attempt(() => api.rewind(entry), true);
  }
  async set(patch: SettingsPatch) {
    try {
      this.settings = await api.settings(patch);
    } catch (error) {
      this.say(error instanceof Error ? error.message : String(error), { warn: true });
    }
  }
  say(text: string, { undo = false, warn = false, work = null, act = null, ms = null, about = '', keep = warn }: Say = {}) {
    this.notice = { id: ++this.#notices, text, undo, warn, work, act, ms };
    if (keep) api.noteBell(text, about);
  }

  // Gezinme

  /** Ekran değişimini yumuşak gösterir. Hareket istemeyen kullanıcıda anında değişir. */
  #move(change: () => void) {
    if (this.hold) return this.hold(() => this.#move(change));
    if (prefersReducedMotion.current || !document.startViewTransition || document.hidden) return change();
    document.startViewTransition(async () => {
      change();
      await tick();
    });
  }
  reset() {
    this.nav = 'today';
    this.projectId = this.picked = this.dialog = this.menu = this.entry = this.logging = this.aiPage = this.gitlabPage = null;
    this.zoom = false;
    this.month = true;
    this.tab = 'tasks';
    this.log = LOG_START;
    this.gitlab = TEAM_START;
    this.chat = CHAT_START;
    this.hold = null;
  }
  go(nav: Nav, projectId: Id | null = null) {
    this.#move(() => {
      this.dialog = this.entry = this.logging = this.aiPage = this.gitlabPage = null;
      this.nav = nav;
      this.projectId = projectId;
      if (nav === 'today') this.zoom = false;
      if (nav === 'worklog') this.leaveLog();
    });
  }
  /** Onaylanan kaydın kaynağı olan konuşma, Chat’in üstünde açılır. Özette görünmese de arşivden gelir. */
  openTalk(ref: Id) {
    this.go('chat');
    this.chat = { ...this.chat, tune: null, open: { at: 'link', id: ref } };
  }
  /** İlk kurulumun adımına geçer. Null kurulumu bitirir, Planım görünür. */
  toSetup(step: SetupStep | null) {
    this.#move(() => (this.setup = step));
    void attempt(() => api.keepSetup(step));
  }
  /** Bir işe gidilince kurulum bitmiş sayılır, yoksa iş onun altında kalırdı. */
  #endSetup() {
    if (this.setup) void attempt(() => api.keepSetup(null));
    this.setup = null;
  }
  pick(day: Day) {
    this.picked = day === this.today ? null : day;
  }
  shiftDay(n: number) {
    this.pick(addDays(this.day, n));
  }
  shiftMonth(n: number) {
    const index = yearOf(this.day) * 12 + monthOf(this.day) - 1 + n, year = Math.floor(index / 12), month = (index % 12) + 1;
    this.pick(makeDay(year, month, Math.min(dateOf(this.day), daysInMonth(year, month))));
  }
  /** Odaklanır ve işin ayrıntısını açar. */
  async open(taskId: Id) {
    if (this.focus?.id !== taskId && !(await this.run({ type: 'focus.set', id: taskId }))) return;
    this.#move(() => {
      this.dialog = this.entry = this.projectId = this.logging = null;
      this.#endSetup();
      this.nav = 'today';
      this.tab = 'tasks';
      this.zoom = true;
    });
  }
  /** Aranan kaydı bulunduğu ekranda gösterir ve kısa süre vurgular. */
  reveal(kind: 'task' | 'wait' | 'message', id: Id) {
    const s = this.state, row = kind === 'task' ? s.tasks[id] : kind === 'wait' ? s.waits[id] : s.messages[id];
    if (!row) return;
    if (!row.projectId || (kind === 'wait' && this.settings.waits)) this.#endSetup();
    if (kind === 'wait' && this.settings.waits) {
      this.go('today');
      this.tab = 'waits';
    } else if (row.projectId) this.go('projects', row.projectId);
    else {
      const t = planned(row as Task, this.today);
      this.go('today');
      // Haftası belli olmayan iş haftalık listede değildir.
      this.tab = t.week || t.doneAt ? 'tasks' : 'rest';
      this.pick(t.late ? this.today : (dayOf(t) ?? (t.week === weekOf(this.today) ? this.today : (t.week ?? this.today))));
      if (t.late) this.allLate = true;
      if (t.doneAt) this.showDone = true;
    }
    this.light(id);
  }
  /** Satırı ya da günü görünür alana getirip kısa süre vurgular. */
  light(id: Id) {
    this.flash = id;
    setTimeout(() => { if (this.flash === id) this.flash = null; }, 2200);
  }
  leaveZoom() {
    this.#move(() => {
      this.zoom = false;
      this.entry = this.logging = null;
    });
  }

  // Çalışma günlüğü

  /** Günlükte görünen günler. */
  get period() {
    const { span, at, more } = this.log;
    return periodOf(span, at ?? this.today, this.today, more);
  }
  /** İstatistiklerde görünen günler. */
  get statsPeriod(): Period {
    const { stats } = this.log;
    return !stats ? this.period : stats.span === 'range' ? { from: stats.from, to: stats.to } : periodOf(stats.span, stats.at ?? this.today, this.today);
  }
  setLog(change: Partial<LogView>) {
    this.log = { ...this.log, ...change };
  }
  /** Günlükte bir günün satırlarını kapatır ya da açar. */
  foldDay(day: Day, closed: boolean) {
    if (this.log.folded.includes(day) !== closed) this.setLog({ folded: closed ? [...this.log.folded, day] : this.log.folded.filter((d) => d !== day) });
  }
  /** Dışa aktarma, istatistikler ya da inceleme açıksa günlüğe döner. */
  leaveLog() {
    this.setLog({ exporting: false, stats: null, review: null });
  }
  /** Görünen dönemin öncesine ya da sonrasına geçer. Elle seçilen aralık kendi uzunluğu kadar kayar. */
  shiftLog(step: -1 | 1) {
    const { span, at, stats } = this.log, move = (x: Span, day: Day | null) => shiftPeriod(x, day ?? this.today, this.today, step);
    if (!stats) return this.setLog({ at: move(span, at), more: 0 });
    if (stats.span !== 'range') return this.setLog({ stats: { span: stats.span, at: move(stats.span, stats.at) } });
    const { from, to } = stats, length = diffDays(from, to) + 1, end = addDays(to, step * length);
    if (to < this.today || step < 0) this.setLog({ stats: end < this.today ? { span: 'range', from: addDays(end, 1 - length), to: end } : { span: 'range', from: addDays(this.today, 1 - length), to: this.today } });
  }
  /** Günlüğü verilen günde açar ve `at` satırını vurgular. Gün zaten görünüyorsa dönem değişmez, son on gündeyse bilinen görünüm gelir. */
  openLog(day: Day, at: Id = day) {
    const { from, to } = this.period, here = this.nav === 'worklog' && day >= from && day <= to;
    const folded = this.log.folded.filter((d) => d !== day);
    this.log = { ...(here ? { ...this.log, waiting: false, exporting: false, stats: null } : day > addDays(this.today, -NEAR) ? LOG_START : { ...LOG_START, at: day }), folded };
    if (this.nav !== 'worklog') this.go('worklog');
    this.light(at);
  }
  /** Ayarlar’ın GitLab sayfalarından birini açar. */
  openGitLab(page: GitLabPage) {
    this.#move(() => {
      this.dialog = this.entry = this.logging = this.aiPage = null;
      this.nav = 'settings';
      this.gitlabPage = page;
    });
  }
  /** Kaydı günlükteki yerinde gösterir ve kısa süre vurgular. */
  openWork(id: Id) {
    const e = this.state.workEntries[id];
    if (e) this.openLog(e.day, id);
  }
  async release() {
    await this.run({ type: 'focus.set', id: null });
    this.leaveZoom();
  }

  show(dialog: Dialog) {
    if (!this.dialog) this.#opener = document.activeElement as HTMLElement | null;
    if (this.dialog?.type === 'meeting') this.logging = null;
    this.menu = null;
    this.dialog = dialog;
  }
  /** Paneli kapatır ve odağı onu açan düğmeye geri verir. */
  close() {
    if (this.dialog?.type === 'meeting') this.logging = null;
    this.dialog = null;
    const opener = this.#opener;
    this.#opener = null;
    if (opener?.isConnected) void tick().then(() => opener.focus({ preventScroll: true }));
  }
  add(kind: Kind = this.nav === 'calendar' ? 'meeting' : 'task', preset: Preset = {}) {
    this.show({ type: 'add', kind, preset: { projectId: this.projectId, ...preset } });
  }

  /** Toplantının notu toplantısıyla açılır. */
  openNote(n: NotePage) {
    const own = n.meetingId && Object.values(this.state.notes).find((x) => x.meetingId === n.meetingId && x.day === n.day);
    if (own && own.id === n.id) this.show({ type: 'meeting', id: n.meetingId!, day: n.day });
    else this.show({ type: 'page', id: n.id, projectId: n.projectId });
  }
  /** Günün kaçıncı dakikasında olduğumuz. */
  get minutes() {
    return minutesAt(this.now);
  }
  project(id: Id | null) {
    return id ? this.state.projects[id] : undefined;
  }
}
export const a = new Asistan();

/** Ana sürece giden bir isteği çalıştırır, sorunu bildirim olarak gösterir. */
export async function attempt(work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    a.say((error as Error).message, { warn: true });
  }
}
/** “12:40”, bugün değilse “20 Ara 12:40”. */
export const clockOf = (at: number) => `${dayAt(at) === a.today ? '' : `${fmtShort(dayAt(at))} `}${clock(minutesAt(at))}`;

/** Toplantının o güne yazılmış notu var mı? */
export const hasNote = (m: { id: Id; day: Day }) => a.noted.has(`${m.id} ${m.day}`);
/** Projesi olmayan kayıtların rengi. */
export const PLAIN = '#8a97a6';
export const colorOf = (id: Id | null) => a.project(id)?.color ?? PLAIN;
export const iconOf = (id: Id | null): ProjectIcon => a.project(id)?.icon ?? 'layers';
export const nameOf = (id: Id | null) => a.project(id)?.name ?? 'Projesiz';
/** Görevin proje içindeki başlığının adı. */
export const headingOf = (t: Pick<Task, 'sectionId'>) => a.state.sections[t.sectionId ?? '']?.title ?? null;
