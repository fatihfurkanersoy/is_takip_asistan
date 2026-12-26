// Yazılan çalışmaya uyan işin arandığı yerel havuz. Bakmak (`look`) istek göndermez, yazmak hiçbir okuma başlatmaz.
// Kendi okumaları dörttür: arka planda projenin açık listesi ile son kapananlar (`tick`), kullanıcı bir iş ararken bilgi eskiyse tek sayfa (`fresh`),
// özellikle istenen arama (`search`) ve inceleme panelinden açılan formla oluşturulan iş (`watch`).
// Sonuç bellekte durur: kayıtlara, Planım önerilerine ve ekibin önbelleğine yazılmaz.
import { LIMITS } from '../core/assist-limits.ts';
import { searchWords, type PoolIssue } from '../core/match.ts';
import { buildPool, openedIssue, seenIssue, type FullPool, type SeenIssue, type Sources, type Watched } from '../core/pool.ts';
import { namesOf, type RawTeamIssue } from '../core/team.ts';
import type { Clock } from './clock.ts';
import { GitLabError, type GitLab } from './gitlab.ts';
import type { GitLabLink, LastRead } from './gitlab-link.ts';
import type { Records } from './records.ts';
import type { TeamLink } from './team-link.ts';

interface Options { records: Records; gitlab: Pick<GitLabLink, 'personal' | 'wait' | 'client'>; team: Pick<TeamLink, 'peek'>; clock: Clock; log?: (where: string, error: unknown) => void;
  /** Panelden açılan formla oluşturulan iş bulundu. */
  onOpened?: (issue: PoolIssue) => void;
}
interface Home { url: string; project: string }
/** Bu proje ve hesap için havuzun kendi okudukları. */
interface Own extends Home, Pick<Sources, 'listed' | 'pages' | 'closed'> { user: number | null }

/** Bir okuma: okunanları özetler ve havuzun bölümüne nasıl konacağını söyler. */
type Read = (git: GitLab, digest: (issues: RawTeamIssue[]) => SeenIssue[]) => Promise<(own: Own, at: number) => Own>;
export interface Searched { problem: string | null; iids: number[] }
/** Saklanan en çok arama sayfası. Son değişenlerin yalnız en yenisi durur. */
const PAGES = 6;
/** Sonucu hatırlanan en çok arama. */
const SEARCHES = 30;
const GITLAB_FAILED = 'GitLab’dan beklenmeyen bir yanıt geldi.';

export class IssuePool {
  #o: Options;
  #own: Own | null = null;
  /** Süren okuma: açık liste ya da son değişenler. Kullanıcının araması ayrıdır. */
  #work: Promise<unknown> | null = null;
  #searching = new Map<string, Promise<Searched>>();
  /** Son aramaların sonucu: harf eklendikçe aynı sözcük yeniden aranmasın. */
  #searched = new Map<string, { at: number; result: Searched }>();
  /** Sunucu → son değişenlerin en son okunduğu an. Arka plandaki liste, kullanıcının beklediği tek sayfayı geciktirmez. */
  #asked = new Map<string, number>();
  /** Açık listenin ve son kapananların en son istendiği an. Hata da verse on beş dakikadan önce yinelenmez. */
  #tried = { listed: -Infinity, closed: -Infinity };
  #wait = 0;
  #built: { from: unknown[]; pool: FullPool } | null = null;
  /** Hesap ya da proje değişince ve yedekten dönünce artar, süren okumanın sonucu atılır. */
  #epoch = 0;
  /** Yeni iş formundan dönüş işareti, bir kez kullanılır. */
  #mark: { until: number; left: boolean } | null = null;
  #away = false;
  /** Uygulamanın bir penceresi önde. Arkadayken açık liste yalnız hiç yoksa okunur. */
  #front = false;
  #returning: (() => void) | null = null;
  /** Panelden açılan form. İşi bulunana ya da süresi dolana kadar pencereye her dönüşte bakılır. */
  #watch: Watched & { until: number; next: number; gap: number } | null = null;
  #seeking: (() => void) | null = null;

  constructor(options: Options) {
    this.#o = options;
    options.records.onRestore(() => this.#forget());
  }
  /** Bağlı proje. Örnek veriler gezilirken gerçek işler karışmaz. */
  get #home(): Home | null {
    const { records } = this.#o, { on, url, project } = records.settings.gitlab;
    return on && url && project && !records.demo ? { url, project } : null;
  }
  #ownOf(home: Home | null): Own | null {
    return home && this.#own?.url === home.url && this.#own.project === home.project ? this.#own : null;
  }

  /** Şu an bilinen işler. Değişen bir şey yoksa yeniden kurulmaz. */
  look(): FullPool {
    const { records, gitlab, team } = this.#o, home = this.#home, known = home ? team.peek() : null, { store } = records;
    const read = gitlab.personal, personal = home && read?.url === home.url && read.project === home.project ? read : null, own = this.#ownOf(home);
    const from = [store, store.rev, home?.url, home?.project, personal, known?.team, own];
    if (this.#built?.from.every((x, i) => x === from[i])) return this.#built.pool;
    const last = home ? records.own.getMeta<LastRead>('gitlab') : undefined;
    const pool = buildPool({
      state: store.state, home, at: last?.at ?? null, me: own?.user ?? personal?.me ?? last?.user ?? null, whole: !last?.partial, dated: last?.dated ?? [], ended: last?.ended ?? [],
      personal, team: known?.team ?? null, finished: known?.finished ?? [], listed: own?.listed ?? null, pages: own?.pages ?? [], closed: own?.closed ?? null,
    });
    this.#built = { from, pool };
    return pool;
  }
  #isFresh(age: number) {
    const { at } = this.look();
    return at !== null && this.#o.clock.now() - at < age;
  }

  // Okuma

  /**
   * Her dakika ve kişisel okumadan sonra çağrılır: projenin açık listesi yoksa ya da eskidiyse okunur, böylece GitLab sekmesi hiç açılmasa da ekip işi bulunur.
   * Ekip okuması yeterliyse açık liste ayrıca istenmez, son kapananlar da bir kez istenir.
   * Sekme okurken ya da yazarken öneri istenmiyorsa istek gitmez.
   */
  tick() {
    const { records, clock, team } = this.#o, { ai } = records.settings, home = this.#home, now = clock.now(), { team: seen, whole, listing } = team.peek(), own = this.#ownOf(home);
    if (!home || !(ai.typing || ai.fill) || this.#work || listing || now < this.#next(home.url)) return;
    /** Bilgi hiç yoksa her zaman, eskidiyse pencere öndeyken istenir. */
    const isDue = (what: 'listed' | 'closed', at: number) => now >= this.#tried[what] + LIMITS.stale && now - at >= LIMITS.stale && (this.#front || !at);
    const reads: Read[] = [];
    if (isDue('listed', Math.max(seen?.at ?? 0, own?.listed?.at ?? 0))) {
      this.#tried.listed = now;
      reads.push(async (git, digest) => {
        const { issues, whole } = await git.opened(home.project, LIMITS.listPages);
        return (own, at) => ({ ...own, listed: { at, whole, issues: digest(issues) } });
      });
    }
    // Ekip okuması, son tam okumadan sonra kapananları da getirir. Son kapananlar o andan sonra bir kez okunduysa yeniden istenmez.
    const closed = own?.closed?.at ?? 0;
    if (isDue('closed', closed && whole && closed >= whole ? Math.max(closed, seen?.at ?? 0) : closed)) {
      this.#tried.closed = now;
      reads.push(async (git, digest) => {
        const issues = await git.recent(home.project, LIMITS.closedPage, true);
        return (own, at) => ({ ...own, closed: { at, issues: digest(issues) } });
      });
    }
    if (reads.length) void this.#start(home, ...reads);
  }
  /**
   * Kullanıcının açık isteğinden önce: proje bilgisi yoksa ya da eskiyse bir kez tazeler.
   * Süren uygun okumaya katılır, süre dolunca beklemeyi bırakır. Bilgi güncelse true döner, hata fırlatmaz.
   */
  async fresh(limit: number = LIMITS.readWait, age: number = LIMITS.stale): Promise<boolean> {
    if (!this.#home) return false;
    if (this.#isFresh(age)) return true;
    await this.#within(this.#o.team.peek().listing ?? this.#work ?? this.#latest(), limit);
    return this.#isFresh(age);
  }
  #within(work: Promise<unknown> | null, limit: number): Promise<void> {
    return work ? new Promise((done) => {
      const stop = this.#o.clock.after(limit, done);
      void work.finally(() => { stop(); done(); });
    }) : Promise.resolve();
  }
  /**
   * Kullanıcının özellikle istediği arama: elde olmayan eski ve kapalı işler de bulunur. En çok iki istek, birer sayfa.
   * Bulunanlar havuza katılır. Aranamadıysa nedeni döner. `again` değilse kendiliğinden aranıyordur: tek istek gider, az önceki aynı arama yinelenmez.
   */
  async search(text: string, again = true): Promise<Searched> {
    const home = this.#home, { clock, gitlab, team } = this.#o, iid = /^#?(\d{1,9})$/.exec(text.trim())?.[1], words = searchWords(text), key = iid ?? words.join(' ');
    const refuse = (problem: string): Searched => ({ problem, iids: [] });
    if (!home) return refuse('Önce Ayarlar’dan GitLab projesini bağla.');
    if (!key) return refuse('Aramak için birkaç harf yaz.');
    if (clock.now() < Math.max(this.#wait, gitlab.wait, team.peek().wait)) return refuse('GitLab bir süre bekletiyor.');
    const last = this.#searched.get(key);
    if (!again && last && clock.now() - last.at < LIMITS.searchFor) return last.result;
    const turn = `${again} ${key}`, same = this.#searching.get(turn);
    if (same) return same;
    let iids: number[] = [];
    const work = this.#fetch(home, async (git, digest) => {
      let found = await git.search(home.project, iid ? Number(iid) : words, LIMITS.searchPage);
      // Sözcüklerin hepsi birlikte geçmiyorsa yalnız en belirleyicisi aranır.
      if (again && !found.length && !iid && words.length > 1) found = await git.search(home.project, words.slice(0, 1), LIMITS.searchPage);
      iids = found.map((i) => i.iid);
      return (own, at) => ({ ...own, pages: [...own.pages.filter((p) => p.latest), ...own.pages.filter((p) => !p.latest).slice(1 - PAGES), { at, latest: false, issues: digest(found) }] });
    }).then((problem) => {
      const result = { problem, iids: problem ? [] : iids };
      if (this.#searched.size >= SEARCHES) this.#searched.delete(this.#searched.keys().next().value!);
      this.#searched.set(key, { at: clock.now(), result });
      return result;
    }).finally(() => this.#searching.delete(turn));
    this.#searching.set(turn, work);
    return work;
  }

  /** Sunucunun ya da kendi sınırımızın izin verdiği ilk an. */
  #next(url: string) {
    return Math.max((this.#asked.get(url) ?? -Infinity) + LIMITS.readGap, this.#wait, this.#o.gitlab.wait, this.#o.team.peek().wait);
  }
  /** Son değişen işlerin tek sayfası. Bir dakikada en çok bir kez başlar, başarısız olursa kendiliğinden yinelenmez. */
  #latest(): Promise<unknown> | null {
    const home = this.#home, { clock } = this.#o;
    if (!home || clock.now() < this.#next(home.url)) return null;
    this.#asked.set(home.url, clock.now());
    return this.#start(home, async (git, digest) => {
      const issues = await git.recent(home.project, LIMITS.readPage);
      return (own, at) => ({ ...own, pages: [...own.pages.filter((p) => !p.latest), { at, latest: true, issues: digest(issues) }] });
    });
  }
  /** Okumalar sırayla yapılır, her birinin sonucu hemen işe yarar. Biri olmazsa sunucu ötekiyle yorulmaz. */
  #start(home: Home, ...reads: Read[]): Promise<unknown> {
    const run = async () => { for (const read of reads) if (await this.#fetch(home, read)) return; };
    return (this.#work = run().finally(() => (this.#work = null)));
  }
  /** Okunanı kendi bölümüne koyar. Okurken bağlantı ya da hesap değiştiyse sonuç atılır. Okunamadıysa nedeni döner. */
  async #fetch(home: Home, read: Read): Promise<string | null> {
    const { clock, gitlab, team, log } = this.#o, epoch = this.#epoch;
    try {
      const git = await gitlab.client();
      if (!git || epoch !== this.#epoch) return 'GitLab bağlantısı kurulamadı.';
      const me = await git.me(), names = namesOf([...(me ? [me] : []), ...(team.peek().team?.people ?? [])]);
      const put = await read(git, (issues) => issues.map((i) => seenIssue(i, me, names))), now = this.#home;
      if (epoch !== this.#epoch || now?.url !== home.url || now.project !== home.project) return 'Bağlantı değişti.';
      this.#own = put(this.#ownOf(home) ?? { ...home, user: me?.id ?? null, listed: null, pages: [], closed: null }, clock.now());
      return null;
    } catch (error) {
      if (error instanceof GitLabError) {
        this.#wait = clock.now() + error.wait;
        return error.message;
      }
      log?.('iş araması', error);
      return GITLAB_FAILED;
    }
  }

  // Tarayıcıdan dönüş

  /** Yeni iş formu gerçekten açıldı. Bir sonraki dönüşte bilgi bir kez sessizce tazelenir. */
  opened() {
    if (this.#home) this.#mark = { until: this.#o.clock.now() + LIMITS.returnFor, left: this.#away };
  }
  /** İnceleme panelinden açılan form. Dönüşte açık liste yerine yalnız en son açılan işlere bakılır. */
  watch(title: string) {
    const now = this.#o.clock.now();
    this.#mark = null;
    if (this.#home) this.#watch = { title, since: now, known: new Set(this.look().issues.map((i) => i.iid)), until: now + LIMITS.returnFor, next: 0, gap: LIMITS.watchGap };
  }
  /** Kullanıcı formu göndermeden dönmüş olabilir: bulunamadıysa sonraki dönüşte yeniden bakılır. */
  #seek() {
    const watch = this.#watch, home = this.#home, { clock, gitlab, team, onOpened } = this.#o, now = clock.now();
    if (!watch || !home || this.#seeking) return;
    if (now > watch.until) return void (this.#watch = null);
    const left = Math.max(watch.next, this.#wait, gitlab.wait, team.peek().wait) - now;
    if (left > 0) return void (this.#seeking = clock.after(left, () => { this.#seeking = null; this.#seek(); }));
    watch.next = now + watch.gap;
    watch.gap = Math.min(2 * watch.gap, LIMITS.readGap);
    const busy = (this.#seeking = () => {});
    let iid: number | null = null;
    void this.#fetch(home, async (git, digest) => {
      const newest = await git.newest(home.project, LIMITS.newest);
      iid = openedIssue(watch, (await git.me())?.id ?? null, newest);
      return (own, at) => ({ ...own, pages: [...own.pages.filter((p) => p.latest), ...own.pages.filter((p) => !p.latest).slice(1 - PAGES), { at, latest: false, issues: digest(newest.map((x) => x.issue)) }] });
    }).then(() => {
      if (this.#seeking === busy) this.#seeking = null;
      // Bu arada başka bir form açıldıysa ya da bağlantı değiştiyse eski aramanın sonucu söylenmez.
      if (this.#watch !== watch) return;
      const found = iid === null ? undefined : this.look().issues.find((i) => i.iid === iid);
      if (!found) return;
      this.#watch = null;
      onOpened?.(found);
    });
  }
  /** Uygulamanın hiçbir penceresi önde değil. */
  blur() {
    this.#away = true;
    this.#front = false;
    if (this.#mark) this.#mark.left = true;
  }
  focus() {
    const mark = this.#mark, { clock } = this.#o, back = clock.now();
    this.#away = false;
    this.#front = true;
    this.#seek();
    if (!mark?.left) return;
    this.#mark = null;
    const home = this.#home;
    if (back > mark.until || !home) return;
    this.#returning?.();
    const read = () => {
      this.#returning = null;
      const at = this.look().at;
      // Bu arada gelen güncel bir okuma aynı işi görmüştür.
      if (at !== null && at >= back) return;
      const { listing } = this.#o.team.peek();
      if (!listing && !this.#work) void this.#latest();
    };
    const left = this.#next(home.url) - back;
    if (left <= 0) return read();
    this.#returning = clock.after(left, read);
  }

  /** Bağlantı kuruldu, kesildi ya da başka hesaba geçildi: eskisinden hiçbir şey kalmaz. */
  reset() {
    this.#forget();
    this.#wait = 0;
  }
  /** Bilinenler ve süren okuma bırakılır. Sunucunun istediği bekleme sürer. */
  #forget() {
    this.#epoch++;
    this.#returning?.();
    this.#seeking?.();
    this.#returning = this.#seeking = this.#watch = this.#mark = this.#own = this.#built = null;
    this.#tried = { listed: -Infinity, closed: -Infinity };
    this.#searched.clear();
  }
}
