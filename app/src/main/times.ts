// GitLab’daki sürelerin okunması ve günlükle karşılaştırılması: hangi dönem, ne zaman, hangi sırayla (K67, K69).
// Süre işlerinin hepsi buradaki tek sıradan geçer: aynı anda tek istek gider, gönderim (time-send.ts) bekleyen okumaların önüne girer.
// Bir hesabın bir projedeki bütün geçmişi önce bir kez alınır, o bitmeden eşitleme de gönderim de başlamaz.
// Karşılaştırmanın kuralları time-sync.ts’tedir. Sonuç kayıtlara dış bilgi olarak yazılır, geri almaya girmez.
import { LIMITS } from '../core/assist-limits.ts';
import { FIRST_DAY, Refusal } from '../core/commands.ts';
import { addDays, dayAt, diffDays, minutesAt, type Day } from '../core/dates.ts';
import { siteOf } from '../core/gitlab.ts';
import { newId } from '../core/ids.ts';
import type { TimesView } from '../core/protocol.ts';
import { cover, staleIn, type Cover } from '../core/time-cover.ts';
import { noNews, reconcile, type TimeNews } from '../core/time-sync.ts';
import { scopeOf, sortTimes, timesSpan, type TimesRead } from '../core/timelogs.ts';
import type { GitLabLink } from './gitlab-link.ts';
import { GitLabError, noPages, type GitLab, type TimePages } from './gitlab.ts';
import type { Records } from './records.ts';

export interface TimesOptions {
  records: Records; gitlab: Pick<GitLabLink, 'client' | 'wait'>; now: () => number;
  /** İki istek arasında durur. */
  pause: (ms: number) => Promise<void>;
  /** Başka bir GitLab okuması sürmüyor mu? Gece taraması öbürlerini bekler. */
  isQuiet?: () => boolean;
  onView?: () => void;
  /** Sıra bitti ve günlükte bir şey değişti. */
  onNews?: (news: TimeNews) => void;
  log?: (where: string, error: unknown) => void;
}
/** Okumanın ya da gönderimin yapıldığı yer. Bağlantı değişince geçersiz olur. */
export interface Place { git: GitLab; server: string; project: string; user: string; site: string; scope: string; epoch: number }
/** Gecenin taraması. `to` sıradaki parçanın son günüdür, `done` turun bittiği gece. */
interface Night { to: Day; span: number; done: Day | null }
/** Saklanan durum. Yalnız günler ve zamanlar durur, süreler kayıtlardadır. */
interface Kept {
  site: string; scope: string; covers: Cover[]; night: Night | null;
  /** Bütün geçmiş bir kez alındı. Alınmadan hiçbir eşitleme ve gönderim başlamaz. */
  full?: boolean;
}
/** Süren ya da yarım kalan ilk alma. Günlüğe ancak hepsi okununca geçer, yarıda kesilirse kaldığı sayfadan sürer. */
interface Book { to: Day; started: number; pages: TimePages }
export const RANK = { write: 0, asked: 1, recent: 2, fill: 3, night: 4 } as const;
interface Job { rank: number; range: [Day, Day] | null; run: () => Promise<void>; done: PromiseWithResolvers<void> }

const KEPT = 'times', SEEN = 'timesSeen', TIDIED = 'timesTidied', LAST_DAY = '9999-12-31';
const DEMO = 'Örnek veriler gezilirken GitLab süreleri okunmaz.', MOVED = 'Bağlantı ya da kayıtlar bu arada değişti.';
const TOO_OLD = 'Süreleri karşılaştırmak için GitLab 15.0 ya da yenisi gerekiyor.', PARTIAL = 'GitLab bazı süre kayıtlarını göstermedi, bu dönem karşılaştırılmadı.';
/** Sunucu bütün kayıtları göstermedi. Eksik bilgiyle hiçbir satır değişmez. */
class Unseen extends GitLabError {}
/** Gece okuması, öne geçen bir iş için sayfaların arasında bırakıldı. */
class Yield extends Error {}

export class Times {
  /** Okunan her dönem. Sonucu bilinmeyen gönderimler bununla çözülür. */
  onRead: (read: TimesRead, started: number) => void = () => {};
  #o: TimesOptions;
  /** Bağlantı, hesap ya da kayıtlar değişince artar: yoldaki yanıtlar kullanılmaz. */
  #epoch = 0;
  #jobs: Job[] = [];
  #job: Job | null = null;
  #next = 0;
  /** Gece okunamadıysa bu ana kadar beklenir. */
  #nightAt = 0;
  #problem: string | null = null;
  #news = noNews();
  #book: Book | null = null;

  constructor(options: TimesOptions) {
    this.#o = options;
    options.records.onRestore(() => this.reset());
    this.#clean();
  }
  /** 1.11.0’ın aldığı bütün geçmiş “son gelen” sayılmaz: kart, güncellemeden ya da eski bir yedekten sonra boş başlar. */
  #clean() {
    const { own } = this.#o.records;
    if (typeof own.getMeta(TIDIED) !== 'number') own.setMeta(TIDIED, this.#o.now());
  }
  /** Bağlantı kuruldu, kesildi ya da yedekten dönüldü. */
  reset() {
    this.#epoch++;
    for (const job of this.#jobs.splice(0)) job.done.reject(new Refusal(MOVED));
    this.#next = this.#nightAt = 0;
    this.#problem = null;
    this.#book = null;
    this.#news = noNews();
    this.#clean();
    this.#o.onView?.();
  }
  get #on() {
    return this.#o.records.settings.gitlab.on && !this.#o.records.demo;
  }
  get #kept(): Kept | null {
    const { url, project } = this.#o.records.settings.gitlab, kept = this.#o.records.own.getMeta<Kept>(KEPT);
    return kept && kept.site === siteOf(url) && kept.scope.startsWith(`${project.toLowerCase()}|`) ? kept : null;
  }
  #keep(patch: Pick<Kept, 'site' | 'scope'> & Partial<Kept>) {
    const kept = this.#kept, same = kept?.scope === patch.scope && kept.site === patch.site;
    this.#o.records.own.setMeta(KEPT, { covers: [], night: null, ...(same && kept), ...patch } satisfies Kept);
  }
  get view(): Omit<TimesView, 'send' | 'working'> {
    const kept = this.#on ? this.#kept : null, isRead = (j: Job | null) => !!j?.range && j.rank < RANK.night;
    return { scope: kept?.scope ?? null, busy: isRead(this.#job) || this.#jobs.some(isRead), covers: kept?.covers ?? [], first: this.isFirst ? { read: this.#book?.pages.times.size ?? 0, total: this.#book?.pages.total ?? null } : null, problem: this.#on ? this.#problem : null, seen: this.#o.records.own.getMeta<number>(SEEN) ?? 0, tidied: this.#o.records.own.getMeta<number>(TIDIED) ?? 0 };
  }
  /** Bu hesabın bu projedeki bütün süreleri daha hiç alınmadı. */
  get isFirst() {
    return this.#on && !this.#kept?.full;
  }
  see() {
    this.#o.records.own.setMeta(SEEN, this.#o.now());
    this.#o.onView?.();
  }
  /** Karttaki “Temizle”: şimdiye kadar gelenler listeden kalkar, günlükte dururlar. */
  tidy() {
    this.#o.records.own.setMeta(TIDIED, this.#o.now());
    this.#o.onView?.();
  }

  // Ne zaman?

  /** Her dakika ve uykudan dönünce, tepside de. */
  tick() {
    const t = this.#o.now();
    if (!this.#on || t < this.#o.gitlab.wait) return;
    if (this.isFirst) return void (t >= this.#next && this.#all());
    if (t >= this.#next) this.#recent(RANK.recent);
    else if (!this.#job && !this.#jobs.length && t >= this.#nightAt && isNight(t) && (this.#o.isQuiet?.() ?? true)) void this.#night(t);
  }
  /**
   * Çalışma Günlüğü’ne her girişte. Son iki hafta beklemeden okunur, iki aya kadar olan eski günler küçük parçalarla ardından gelir.
   * Görünen günler de her girişte okunur ki “Son kontrol” onların saati olsun: son iki haftaya bitişiklerse aynı istekte, en çok bir parça kadar.
   */
  enter(from?: Day, to?: Day) {
    if (!this.#on) return;
    if (this.isFirst) return this.#all();
    const today = dayAt(this.#o.now()), recent = addDays(today, 1 - LIMITS.timesDays), last = min(to ?? today, today), near = last >= addDays(recent, -1);
    const start = near ? max(min(from ?? recent, recent), addDays(today, 1 - LIMITS.timesPiece)) : recent;
    this.#recent(RANK.asked, start);
    if (!near) {
      const first = max(from ?? last, addDays(last, 1 - LIMITS.timesPiece));
      void this.#queue(RANK.asked, () => this.#period(first, last), [first, last]).catch(() => {});
    }
    this.#fill(timesSpan(today)[0], addDays(start, -1), LIMITS.timesDays, RANK.fill);
  }
  /** Seçilen dönemin eksik ve eskimiş bölümleri sıranın önüne geçer. */
  look(from: Day, to: Day) {
    if (this.isFirst) return this.#all();
    if (this.#on) this.#fill(from, min(to, dayAt(this.#o.now())), LIMITS.timesPiece, RANK.asked);
  }
  /** “Yenile”. Süren okumaya katılmaz: kullanıcı GitLab’da az önce bir şey değiştirmiş olabilir. */
  refresh(from: Day, to: Day) {
    if (this.isFirst) return this.#all();
    const last = min(to, dayAt(this.#o.now()));
    if (this.#on && from <= last) void this.#queue(RANK.asked, () => this.#period(from, last), [from, last], false).catch(() => {});
  }
  #recent(rank: number, from = addDays(dayAt(this.#o.now()), 1 - LIMITS.timesDays)) {
    const today = dayAt(this.#o.now());
    this.#soonOr(this.#queue(rank, () => this.#period(from, today), [from, today]));
  }
  /** Bağlanınca ve bu özelliğin geldiği güncellemeden sonra bir kez. Bu sırada istenen öbür okumalar bunu bekler. */
  #all() {
    this.#soonOr(this.#queue(RANK.recent, () => this.#check(async () => {
      const place = await this.open();
      if (this.isFirst) await this.#gather(place);
    }), [FIRST_DAY, LAST_DAY]));
  }
  /** Sonraki kendiliğinden okuma. Bu okunamazsa daha erken denenir. */
  #soonOr(done: Promise<void>) {
    this.#next = this.#o.now() + LIMITS.timesEvery;
    done.catch(() => { this.#next = Math.min(this.#next, this.#o.now() + LIMITS.timesRetry); });
  }
  #fill(from: Day, to: Day, most: number, rank: number) {
    if (from > to) return;
    for (const [a, b] of staleIn(this.#kept?.covers ?? [], from, to, this.#o.now() - LIMITS.timesEvery, most)) void this.#queue(rank, () => this.#period(a, b), [a, b]).catch(() => {});
  }
  /** Bugünden geriye doğru tek parça. Yarım kalan tur sonraki gece kaldığı yerden sürer, biten tur o gece yeniden başlamaz. */
  async #night(t: number) {
    const kept = this.#kept, tonight = dayAt(t);
    if (!kept || kept.night?.done === tonight) return;
    const { to, span } = kept.night && !kept.night.done ? kept.night : { to: tonight, span: LIMITS.timesPiece }, from = max(FIRST_DAY, addDays(to, 1 - span));
    await this.#queue(RANK.night, async () => {
      const place = await this.open();
      if (this.isFirst) return;
      let empty = false;
      try {
        empty = !(await this.read(place, from, to, true)).logs.length;
      } catch (error) {
        // Bir bölümü görünmeyen eski dönem atlanır, öbür dönemleri bekletmez.
        if (!(error instanceof Unseen)) throw error;
      }
      this.#keep({ ...pick(place), night: { to: addDays(from, -1), span: empty ? Math.min(span * 2, LIMITS.timesNightMost) : LIMITS.timesPiece, done: from === FIRST_DAY ? tonight : null } });
    }, [from, to]).catch(() => { this.#nightAt = this.#o.now() + LIMITS.timesRetry; });
  }

  // Sıra

  /** Aynı dönem zaten sıradaysa ya da okunuyorsa yenisi eklenmez, bekleyen öne geçer. */
  #queue(rank: number, run: () => Promise<void>, range: [Day, Day], join = true): Promise<void> {
    const holds = (j: Job | null) => !!j?.range && j.range[0] <= range[0] && j.range[1] >= range[1], there = this.#jobs.find(holds);
    if (there) there.rank = Math.min(there.rank, rank);
    const running = join && this.#job && holds(this.#job) && this.#job.rank < RANK.night ? this.#job : null;
    return (there ?? running)?.done.promise ?? this.add(rank, run, range);
  }
  add(rank: number, run: () => Promise<void>, range: [Day, Day] | null = null): Promise<void> {
    const job: Job = { rank, range, run, done: Promise.withResolvers() };
    this.#jobs.push(job);
    void this.#pump();
    return job.done.promise;
  }
  async #pump() {
    if (this.#job) return;
    for (let first = true; this.#jobs.length; first = false) {
      // Kimsenin beklemediği okumaların arasında durulur, o sırada gelen istek öne geçer.
      if (!first && this.#jobs.every((j) => j.rank >= RANK.fill)) await this.#o.pause(LIMITS.pause);
      const job = this.#jobs.sort((a, b) => a.rank - b.rank)[0];
      if (!job || this.#job) return;
      this.#jobs.shift();
      this.#job = job;
      this.#o.onView?.();
      try {
        await job.run();
        job.done.resolve();
      } catch (error) {
        job.done.reject(error);
      }
      this.#job = null;
    }
    this.#o.onView?.();
    const news = this.#news;
    this.#news = noNews();
    if (Object.values(news).some((ids) => ids.length)) this.#o.onNews?.(news);
  }

  // Okuma

  /** Bağlantı, hesap ve istemci. Sunucu beklettiyse istek göndermez. */
  async open(): Promise<Place> {
    const { records, gitlab, now } = this.#o, epoch = this.#epoch, { url: server, project } = records.settings.gitlab;
    if (records.demo) throw new Refusal(DEMO);
    if (now() < gitlab.wait) throw new GitLabError('GitLab bir süre bekletiyor.', 429, gitlab.wait - now());
    const git = await gitlab.client();
    if (!git) throw new Refusal(records.settings.gitlab.on ? 'GitLab erişim anahtarını yeniden yaz.' : 'Önce GitLab’a bağlan.');
    const user = (await git.me())?.username;
    if (!user) throw new Refusal('GitLab bu anahtarın kime ait olduğunu söylemedi. Süreler hesap bilinmeden karşılaştırılmaz.');
    const place = { git, server, project, user, site: siteOf(server), scope: scopeOf(project, user), epoch };
    this.hold(place);
    // Hesabın değiştiği ancak burada anlaşılır: yenisinin geçmişi daha alınmamıştır.
    if (this.#kept?.scope !== place.scope) this.#keep(pick(place));
    return place;
  }
  /** Bağlantı bu arada değiştiyse yanıt kullanılmaz, yeni istek gönderilmez. */
  hold({ epoch }: Pick<Place, 'epoch'>) {
    if (epoch !== this.#epoch || this.#o.records.demo) throw new Refusal(MOVED);
  }
  get context() {
    const now = this.#o.now();
    return { now, today: dayAt(now), id: () => newId(now) };
  }
  /** Dönemi okur ve günlüğe işler. Eksik okuma hata verir, hiçbir şeyi değiştirmez. */
  async read(place: Place, from: Day, to: Day, slow = false): Promise<TimesRead> {
    const { now, pause } = this.#o, started = now();
    const read = await this.#fetch(place, from, to, async () => {
      await pause(slow ? LIMITS.nightPause : LIMITS.pause);
      this.hold(place);
      if (slow && this.#jobs.length) throw new Yield();
    });
    if (!read.whole) throw new Unseen(PARTIAL);
    this.#apply(place, read, started, now());
    return read;
  }
  async #fetch(place: Place, from: Day, to: Day, rest: () => Promise<void>, pages?: TimePages): Promise<TimesRead> {
    const { server, project, user } = place;
    // Sunucunun günü bu bilgisayarınkinden farklı başlayabilir: bir gün geniş istenir, fazlası ayıklanır.
    const answer = await place.git.times(project, user, addDays(from, -1), addDays(to, 1), rest, pages);
    this.hold(place);
    if (!answer) throw new GitLabError(TOO_OLD);
    return sortTimes(answer, { server, project, user, from, to });
  }
  #apply(place: Place, read: TimesRead, started: number, at: number) {
    const { own } = this.#o.records, { changes, news } = reconcile(own.state, read, this.context);
    own.external(changes);
    this.#keep({ ...pick(place), covers: cover(this.#kept?.scope === place.scope ? this.#kept.covers : [], read.from, read.to, at) });
    this.onRead(read, started);
    for (const kind of Object.keys(news) as (keyof TimeNews)[]) this.#news[kind].push(...news[kind]);
  }
  /** Bütün geçmişi okur, sonra hepsini birden günlükle karşılaştırır. */
  async #gather(place: Place) {
    const { now, pause, onView } = this.#o, book = (this.#book ??= { to: dayAt(now()), started: now(), pages: noPages() });
    const rest = async () => {
      onView?.();
      await pause(LIMITS.pause);
      this.hold(place);
    };
    for (const read of await this.#sound(place, FIRST_DAY, book.to, rest, book.pages)) this.#apply(place, read, book.started, book.started);
    this.#book = null;
    // Bütün geçmiş “son gelen” değildir, kart bundan sonra gelenlerle başlar.
    this.tidy();
    this.#keep({ ...pick(place), full: true, night: { to: book.to, span: LIMITS.timesPiece, done: dayAt(now()) } });
  }
  /** Sunucu bir kaydı göstermediyse aralık bölünür ve yalnız o kaydın dönemi dışarıda kalır. O dönem açılınca yeniden okunur ve nedeni yazar. */
  async #sound(place: Place, from: Day, to: Day, rest: () => Promise<void>, pages?: TimePages): Promise<TimesRead[]> {
    const read = await this.#fetch(place, from, to, rest, pages), days = diffDays(from, to) + 1, half = addDays(from, Math.floor(days / 2));
    if (read.whole) return [read];
    if (days <= LIMITS.timesPiece) return [];
    const out: TimesRead[] = [];
    for (const [a, b] of [[from, addDays(half, -1)], [half, to]] as const) {
      await rest();
      out.push(...await this.#sound(place, a, b, rest));
    }
    return out;
  }
  /** Okunamazsa nedeni ekranda yazar, eldeki karşılaştırma durur. */
  async #check(run: () => Promise<void>) {
    const epoch = this.#epoch;
    try {
      await run();
      this.#problem = null;
    } catch (error) {
      if (epoch === this.#epoch) {
        this.failed(error);
        // Sunucu yanıt vermiyorken sıradaki dönemler de denenmez, her biri ayrıca beklerdi.
        const left = this.#jobs.filter((j) => j.range && !(error instanceof Unseen));
        this.#jobs = this.#jobs.filter((j) => !left.includes(j));
        for (const job of left) job.done.reject(error);
      }
      throw error;
    }
  }
  #period = (from: Day, to: Day) => this.#check(async () => {
    const place = await this.open();
    await (this.isFirst ? this.#gather(place) : this.read(place, from, to));
  });
  failed(error: unknown) {
    if (error instanceof GitLabError) this.#o.gitlab.wait = Math.max(this.#o.gitlab.wait, this.#o.now() + error.wait);
    else if (!(error instanceof Refusal)) this.#o.log?.('süreler', error);
    this.#problem = error instanceof Refusal ? error.message : 'GitLab’dan beklenmeyen bir yanıt geldi.';
  }
  /** Gönderimden önce: o günler `within` içinde okunmadıysa yeniden okunur. Uzak günler ayrı ayrı istenir. */
  async renew(place: Place, days: Day[], within: number) {
    const all = [...new Set(days)].sort(), since = this.#o.now() - within, near = diffDays(all[0]!, all.at(-1)!) < LIMITS.timesPiece;
    const isFresh = (from: Day, to: Day) => within > 0 && !staleIn(this.#kept?.scope === place.scope ? this.#kept.covers : [], from, to, since, LIMITS.timesNightMost).length;
    for (const [from, to] of near ? [[all[0]!, all.at(-1)!] as const] : all.map((d) => [d, d] as const)) if (!isFresh(from, to)) await this.read(place, from, to);
  }
  /** Sonucu bilinmeyen gönderim için dakika başı beklenmeden, sunucuya zaman tanıyarak yeniden bakılır. */
  soon() {
    this.#next = Math.min(this.#next, this.#o.now() + LIMITS.timesSettle);
  }
}
const pick = ({ site, scope }: Place) => ({ site, scope });
const min = (a: Day, b: Day) => (a < b ? a : b), max = (a: Day, b: Day) => (a > b ? a : b);
/** Son saatte yeni parça başlatılmaz. */
const isNight = (t: number) => { const hour = minutesAt(t) / 60; return hour >= LIMITS.timesNight[0] && hour < LIMITS.timesNight[1]; };
