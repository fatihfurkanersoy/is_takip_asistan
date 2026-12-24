// Günlükte aranacak işlerin yerel havuzu. Bakmak (`look`) istek göndermez.
// Yalnız kullanıcı bir işi özellikle ararken ya da taslak açarken, bilgi eskiyse tek sayfalık bir ek okuma yapılabilir (`fresh`).
// Sonuç bellekte durur: kayıtlara, Planım önerilerine ve ekibin önbelleğine yazılmaz.
import { LIMITS } from '../core/assist-limits.ts';
import { buildPool, type FullPool, type Sources } from '../core/pool.ts';
import type { Clock } from './clock.ts';
import { GitLabError, type GitLab } from './gitlab.ts';
import type { GitLabLink, LastRead } from './gitlab-link.ts';
import type { Records } from './records.ts';
import type { TeamLink } from './team-link.ts';

interface Options { records: Records; gitlab: Pick<GitLabLink, 'personal' | 'wait' | 'client'>; team: Pick<TeamLink, 'peek'>; clock: Clock; log?: (where: string, error: unknown) => void }
interface Recent extends NonNullable<Sources['recent']> { url: string; project: string }

export class IssuePool {
  #o: Options;
  #recent: Recent | null = null;
  #work: Promise<void> | null = null;
  /** Sunucu → son ek okumanın başladığı an. */
  #asked = new Map<string, number>();
  #wait = 0;
  #built: { from: unknown[]; pool: FullPool } | null = null;
  /** Hesap ya da proje değişince ve yedekten dönünce artar, süren okumanın sonucu atılır. */
  #epoch = 0;
  /** Yeni iş formundan dönüş işareti, bir kez kullanılır. */
  #mark: { until: number; left: boolean } | null = null;
  #away = false;
  #returning: (() => void) | null = null;

  constructor(options: Options) {
    this.#o = options;
    options.records.onRestore(() => this.#forget());
  }
  /** Bağlı proje. Örnek veriler gezilirken gerçek işler karışmaz. */
  get #home() {
    const { records } = this.#o, { on, url, project } = records.settings.gitlab;
    return on && url && project && !records.demo ? { url, project } : null;
  }

  /** Şu an bilinen işler. Değişen bir şey yoksa yeniden kurulmaz. */
  look(): FullPool {
    const { records, gitlab, team } = this.#o, home = this.#home, known = home ? team.peek().team : null, { store } = records;
    const own = gitlab.personal, personal = home && own?.url === home.url && own.project === home.project ? own : null;
    const recent = home && this.#recent?.url === home.url && this.#recent.project === home.project ? this.#recent : null;
    const from = [store, store.rev, home?.url, home?.project, personal, known, recent];
    if (this.#built?.from.every((x, i) => x === from[i])) return this.#built.pool;
    const last = home ? records.own.getMeta<LastRead>('gitlab') : undefined;
    const pool = buildPool({ state: store.state, home, at: last?.at ?? null, me: personal?.me ?? last?.user ?? null, whole: !last?.partial, personal, team: known, recent });
    this.#built = { from, pool };
    return pool;
  }
  get #isFresh() {
    const { at } = this.look();
    return at !== null && this.#o.clock.now() - at < LIMITS.stale;
  }

  /**
   * Kullanıcının açık isteğinden önce: proje bilgisi yoksa ya da eskiyse bir kez tazeler.
   * Süren uygun okumaya katılır, süre dolunca beklemeyi bırakır. Bilgi güncelse true döner, hata fırlatmaz.
   */
  async fresh(): Promise<boolean> {
    if (!this.#home) return false;
    if (this.#isFresh) return true;
    await this.#within(this.#o.team.peek().listing ?? this.#work ?? this.#read());
    return this.#isFresh;
  }
  #within(work: Promise<void> | null): Promise<void> {
    return work ? new Promise((done) => {
      const stop = this.#o.clock.after(LIMITS.readWait, done);
      void work.finally(() => { stop(); done(); });
    }) : Promise.resolve();
  }
  /** Sunucunun ya da kendi sınırımızın izin verdiği ilk an. */
  #next(url: string) {
    return Math.max((this.#asked.get(url) ?? -Infinity) + LIMITS.readGap, this.#wait, this.#o.gitlab.wait, this.#o.team.peek().wait);
  }
  /** Tek sayfalık okuma. Bir dakikada en çok bir kez başlar, başarısız olursa kendiliğinden yinelenmez. */
  #read(): Promise<void> | null {
    const home = this.#home, { clock } = this.#o;
    if (!home || clock.now() < this.#next(home.url)) return null;
    this.#asked.set(home.url, clock.now());
    return (this.#work = this.#fetch(home, this.#epoch).finally(() => (this.#work = null)));
  }
  async #fetch(home: { url: string; project: string }, epoch: number) {
    const { clock, gitlab, log } = this.#o;
    try {
      const git: GitLab | null = await gitlab.client();
      if (!git || epoch !== this.#epoch) return;
      const issues = await git.recent(home.project, LIMITS.readPage), now = this.#home;
      // Okurken bağlantı değiştiyse sonuç başka hesaba geçmez.
      if (epoch !== this.#epoch || now?.url !== home.url || now.project !== home.project) return;
      this.#recent = { ...home, at: clock.now(), issues, me: git.known };
    } catch (error) {
      if (error instanceof GitLabError) this.#wait = clock.now() + error.wait;
      else log?.('iş araması', error);
    }
  }

  // Tarayıcıdan dönüş

  /** Yeni iş formu gerçekten açıldı. Bir sonraki dönüşte bilgi bir kez sessizce tazelenir. */
  opened() {
    if (this.#home) this.#mark = { until: this.#o.clock.now() + LIMITS.returnFor, left: this.#away };
  }
  /** Uygulamanın hiçbir penceresi önde değil. */
  blur() {
    this.#away = true;
    if (this.#mark) this.#mark.left = true;
  }
  focus() {
    const mark = this.#mark, { clock } = this.#o, back = clock.now();
    this.#away = false;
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
      if (!listing && !this.#work) void this.#read();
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
    this.#returning = this.#mark = this.#recent = this.#built = null;
  }
}
