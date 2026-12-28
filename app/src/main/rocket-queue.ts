// Rocket.Chat’e giden bütün isteklerin tek sırası: bağlantı denemesi, saklanan mesaj, eşitleme, yorum, fotoğraf ve geçmiş araması.
// Aynı anda tek istek gider. Sunucu beklettiyse süresi dolmadan kimse geçemez: “Yenile”, başka oda ve programı yeniden açmak da.
import { RESTS, type RestWhy, type Waiting } from '../core/chat/box.ts';
import { CHAT } from '../core/chat/limits.ts';
import { Refusal } from '../core/commands.ts';
import { clock as fmtClock, minutesAt } from '../core/dates.ts';
import type { Clock } from './clock.ts';

/** `user` kullanıcının beklediği, `fresh` güncel değişiklikler, `scan` ilk okuma ve geçmiş taraması. */
export type Rank = 'user' | 'fresh' | 'scan';
const RANKS: Rank[] = ['user', 'fresh', 'scan'];
/** Program kapanınca da duran bekleme. Yalnız kendi sunucusunu bağlar. */
export interface Rest {
  server: string; until: number; strikes: number;
  /** Sunucuya hiç ulaşılamadı. Bekleten sunucu değildir, kullanıcının kendi isteği hemen denenir. */
  soft?: true;
  /** Sunucu hata verdi. Bekleme aynıdır, yalnız nedeni ayrı söylenir. */
  failed?: true;
}
const whyOf = ({ soft, failed }: Rest): RestWhy => (soft ? 'lost' : failed ? 'error' : 'busy');
const SERVERS = 5;
/** Sunucunun hız bilgisi. `route`: yalnız o uç beklesin, `after`: her şey beklesin. Süreler milisaniyedir. */
export interface Pressure { route?: number; after?: number }

export class Stopped extends Refusal {
  constructor() {
    super('İstek iptal edildi.');
  }
}
export class Resting extends Refusal {
  readonly until: number;
  constructor(rest: Rest) {
    super(`${RESTS[whyOf(rest)]}. ${fmtClock(minutesAt(rest.until + 59_999)).replace(':', '.')} olunca yeniden denenebilir.`);
    this.until = rest.until;
  }
}
interface Job { server: string; route: string; rank: Rank; key: string | null; run(): Promise<unknown>; done(value: unknown): void; fail(error: unknown): void; signal: AbortSignal | undefined; result: Promise<unknown> }
export interface QueueOptions {
  clock: Clock;
  load?: () => unknown; save?: (rests: Rest[]) => void;
  /** Denemede kısalır. */
  gap?: number; window?: number;
  /** Beklemeye eklenen küçük fark, 0–1 arası. Verilmezse eklenmez. */
  random?: () => number;
}

export class RocketQueue {
  #o: QueueOptions;
  #jobs: Job[] = [];
  #running = false;
  #starts: { at: number; rank: Rank }[] = [];
  #rests: Rest[] = [];
  #routes = new Map<string, number>();
  #calm = 0;
  #wake: (() => void) | null = null;
  /** Toplam istek, ölçüm için. */
  sent = 0;

  constructor(options: QueueOptions) {
    this.#o = options;
    const saved = options.load?.();
    if (!Array.isArray(saved)) return;
    this.#rests = (saved as Partial<Rest>[]).filter((x): x is Rest => typeof x?.server === 'string' && typeof x.until === 'number' && typeof x.strikes === 'number').slice(-SERVERS);
  }
  get #now() {
    return this.#o.clock.now();
  }
  /** Beklenen an ve nedeni. Kullanıcının isteği (`user`) ulaşılamayan sunucuyu beklemez. */
  resting(server: string, rank: Rank = 'fresh'): Waiting | null {
    const rest = this.#resting(server, rank);
    return rest && { until: rest.until, why: whyOf(rest) };
  }
  #resting(server: string, rank: Rank) {
    const rest = this.#restOf(server);
    return rest && rest.until > this.#now && !(rest.soft && rank === 'user') ? rest : null;
  }
  #restOf(server: string) {
    return this.#rests.find((x) => x.server === server);
  }
  get waiting() {
    return this.#jobs.length;
  }
  /** Aynı anahtarlı bekleyen istek ikinci kez gitmez, ikisi de aynı yanıtı alır. */
  add<T>(server: string, route: string, rank: Rank, run: () => Promise<T>, { key = null, signal }: { key?: string | null; signal?: AbortSignal | undefined } = {}): Promise<T> {
    const rest = this.#resting(server, rank);
    if (rest) return Promise.reject(new Resting(rest));
    if (signal?.aborted) return Promise.reject(new Stopped());
    const twin = key && this.#jobs.find((j) => j.server === server && j.key === key && !j.signal?.aborted);
    if (twin) {
      if (RANKS.indexOf(rank) < RANKS.indexOf(twin.rank)) twin.rank = rank;
      return twin.result as Promise<T>;
    }
    const { promise, resolve, reject } = Promise.withResolvers<unknown>();
    promise.catch(() => {});
    this.#jobs.push({ server, route, rank, key, run, done: resolve, fail: reject, signal, result: promise });
    this.#pump();
    return promise as Promise<T>;
  }

  #pump() {
    if (this.#running) return;
    this.#wake?.();
    this.#wake = null;
    this.#jobs = this.#jobs.filter((j) => {
      const rest = this.#resting(j.server, j.rank), dead = j.signal?.aborted ? new Stopped() : rest ? new Resting(rest) : null;
      if (dead) j.fail(dead);
      return !dead;
    });
    if (!this.#jobs.length) return;
    const now = this.#now, window = this.#o.window ?? CHAT.window, gap = (this.#o.gap ?? CHAT.gap) * (1 + (this.#restOf(this.#jobs[0]!.server)?.strikes ?? 0));
    this.#starts = this.#starts.filter((s) => now - s.at < window);
    const last = this.#starts.at(-1), full = (n: number, starts = this.#starts) => (starts.length >= n ? starts[starts.length - n]!.at + window : 0);
    const early = Math.max(last ? last.at + gap : 0, full(CHAT.most)), scans = full(CHAT.scan, this.#starts.filter((s) => s.rank === 'scan'));
    let best: Job | null = null, soonest = Infinity;
    for (const rank of RANKS) for (const j of this.#jobs) {
      if (j.rank !== rank) continue;
      const at = Math.max(early, rank === 'scan' ? scans : 0, this.#routes.get(`${j.server} ${j.route}`) ?? 0);
      if (at <= now) best ??= j;
      soonest = Math.min(soonest, at);
    }
    if (best) void this.#run(best);
    else this.#wake = this.#o.clock.after(Math.max(1, soonest - now), () => { this.#wake = null; this.#pump(); });
  }
  async #run(job: Job) {
    this.#running = true;
    this.#jobs.splice(this.#jobs.indexOf(job), 1);
    this.#starts.push({ at: this.#now, rank: job.rank });
    this.sent++;
    try {
      job.done(await job.run());
    } catch (error) {
      job.fail(error);
    } finally {
      this.#running = false;
      this.#pump();
    }
  }

  /** Yanıtın hız başlıkları. Hakkı biten uç, sıfırlanana kadar bekler. */
  press(server: string, route: string, { route: left, after }: Pressure) {
    if (left) this.#routes.set(`${server} ${route}`, this.#now + left);
    if (after) this.#hold(server, this.#now + after, this.#restOf(server)?.strikes ?? 0);
  }
  /** Sunucu reddetti ya da yanıt vermedi. `told` sunucunun söylediği süredir, yoksa bekleme her seferinde uzar. */
  strike(server: string, told: number | null, why: RestWhy) {
    const strikes = Math.min((this.#restOf(server)?.strikes ?? 0) + 1, CHAT.rests.length), wait = CHAT.rests[strikes - 1]!;
    this.#calm = 0;
    // Aynı anda bekleyen bilgisayarlar birlikte dönmesin.
    this.#hold(server, this.#now + (told ?? wait) + Math.round((this.#o.random?.() ?? 0) * 3000), strikes, why);
  }
  calm(server: string) {
    const rest = this.#restOf(server);
    if (rest?.soft) return this.#hold(server, 0, 0);
    if (!rest?.strikes || ++this.#calm < CHAT.calm) return;
    this.#calm = 0;
    this.#hold(server, rest.until, rest.strikes - 1);
  }
  /** Beklemeleri yeniden saklar. Yedeğe dönünce kayıttaki eski bilgi bunun yerine geçmesin. */
  keep() {
    this.#o.save?.(this.#rests);
  }
  #hold(server: string, until: number, strikes: number, why: RestWhy = 'busy') {
    this.#rests = this.#rests.filter((x) => x.server !== server);
    if (strikes || until > this.#now) this.#rests = [...this.#rests, { server, until, strikes, ...(why === 'lost' && { soft: true as const }), ...(why === 'error' && { failed: true as const }) }].slice(-SERVERS);
    this.#o.save?.(this.#rests);
  }
}
