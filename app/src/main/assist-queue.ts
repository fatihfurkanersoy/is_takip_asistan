// Öneri isteklerinin modele gittiği tek kuyruk. Pencerelerin hepsi buradan geçer: aynı anda tek istek, yazarken bütçe,
// geçici hatada bekleme, aynı içerik için tek çağrı. Ne sorulduğunu ve yanıttan ne çıkacağını assist-link.ts bilir.
import type { AiEnd, AiPlace, Tokens } from '../core/ai-log.ts';
import type { PromptBook, PromptId } from '../core/ai-prompts.ts';
import { guessTokens } from '../core/assist.ts';
import { LIMITS } from '../core/assist-limits.ts';
import type { Id } from '../core/model.ts';
import type { AiSettings } from '../core/settings.ts';
import type { AiBook } from './ai-book.ts';
import { AiError, callAi, chatAnswer, chatBodies, type Prompt, type Server } from './ai-client.ts';
import type { Clock } from './clock.ts';
import type { Fetch } from './outside.ts';

export interface QueueOptions {
  book: AiBook; clock: Clock;
  /** Özetlerle aynı sunucu. Bağlantı kapalıysa null. */
  access: () => Promise<Server | null>;
  fetch?: Fetch; log?: (where: string, error: unknown) => void;
}
/** Bir formun beklediği yer. Yerinden kalkan forma sonuç verilmez. */
export interface Seat {
  over: boolean;
  /** Bir isteği bekliyor. */
  asking: boolean;
  leave: (stop: boolean) => void;
}
export const newSeat = (): Seat => ({ over: false, asking: false, leave: () => {} });
/** Biten isteğin sonucu. `row` işlem geçmişindeki satırıdır. */
export interface Outcome {
  text: string | null; problem: string | null; row: Id | null; tokens: Tokens | null;
  /** Modelin yanıt süresi ve isteğin sırada geçirdiği süre. Yanıt bellekten geldiyse `cached`. */
  ms: number; queue: number; cached: boolean;
}
export interface Spec {
  key: string; prompt: Prompt; tokens: number;
  /** Yanıtın en çok kaç token olabileceği. Yazılmazsa `LIMITS.answer`. */
  most?: number;
  /** Ham yanıt kabul edilebilir mi? */
  check: (raw: string) => boolean;
  /** Geçmişe yazılacak satır. Metin içermez. */
  row: { job: (raw: string) => { job: PromptId; end: AiEnd; iid: number | null }; place: AiPlace; parts: PromptId[]; prompts: PromptBook; scanned: number; sent: number; labels: number; prefs: number; shortened: boolean };
}
interface Job extends Spec {
  /** Kullanıcı mı istedi? Yalnız yazarken sorulanlar bütçeye girer. */
  asked: boolean;
  /** Sıraya girdiği an. */
  made: number;
  seats: Map<Seat, (outcome: Outcome | null) => void>;
  halt: (why: 'timeout' | 'cancelled') => void;
  /** Kullanıcı süren isteğe katılınca bekleme uzar. */
  extend: () => void;
}

/** Hatanın metni günlükten ya da modelin yanıtından parça taşıyabilir. Hata kaydına yalnız türü gider. */
export const kindOf = (error: unknown) => (error instanceof Error ? [error.name, (error as { code?: unknown }).code].filter(Boolean).join(' ') : 'bilinmeyen hata');
export const PROBLEMS = { timeout: 'Yanıt gelmedi.', broken: 'Model beklenen biçimde yanıt vermedi.', shape: 'Model isteğin biçimini kabul etmedi. Yeniden dene.', big: 'Bu istek modelin sınırına sığmıyor.' };
const resting = (left: number) => `Az önce yanıt alınamadı. ${left > 90_000 ? `${Math.ceil(left / 60_000)} dk` : `${Math.ceil(left / 1000)} sn`} sonra yeniden denenebilir.`;

export class AssistQueue {
  #o: QueueOptions;
  #ai: () => AiSettings;
  #running: Job | null = null;
  /** Kullanıcının istedikleri sırayla, yazarken sorulanın ise yalnız en yenisi bekler. */
  #queue: Job[] = [];
  #latest: Job | null = null;
  #wake: (() => void) | null = null;
  #starts: number[] = [];
  /** Son yanıtın süresi. Sunucu hızlıysa yazarken sık sorulabilir, yavaşsa ya da hızı bilinmiyorsa seyrek sorulur. */
  #speed: number | null = null;
  #cache = new Map<string, { at: number; outcome: Outcome }>();
  /** Geçici hatadan sonra hiçbir istek bu andan önce başlamaz. */
  #rest = { until: 0, count: 0 };
  /** Sunucu anahtarı kabul etmedi. Ayar değişene ya da kullanıcı kendisi deneyene kadar yazarken sorulmaz. */
  #barred = false;
  /** Bırakılınca artar, süren isteğin yanıtı belleğe girmez. */
  #epoch = 0;

  constructor(options: QueueOptions, ai: () => AiSettings) {
    this.#o = options;
    this.#ai = ai;
  }
  /** Bellekte duran yanıtlar. */
  get answers() {
    return this.#cache.size;
  }

  answer(key: string): Outcome | null {
    const held = this.#cache.get(key);
    if (held && this.#o.clock.now() - held.at < LIMITS.cacheFor) return { ...held.outcome, queue: 0, cached: true };
    this.#cache.delete(key);
    return null;
  }
  /** Süren ya da sırada bekleyen istek. */
  #find(key: string): Job | null {
    return [this.#running, ...this.#queue, this.#latest].find((j) => j?.key === key) ?? null;
  }
  /** Bu içerik daha önce soruldu ya da şu an soruluyor. */
  knows(key: string) {
    return !!this.answer(key) || !!this.#find(key);
  }
  /** Yazarken sorulmaz: sunucu geçici hatadan sonra dinleniyor ya da anahtarı kabul etmedi. */
  get resting() {
    return this.#barred || this.#o.clock.now() < this.#rest.until;
  }
  /** Yazarken sorulsa yanıtı o ana kadar gelebilir mi? Gelemeyecekse kimse boşuna bekletilmez. */
  soon(key: string, until: number) {
    return !!this.answer(key) || ((this.#speed ?? 0) + (this.#running ? this.#o.clock.now() : this.#allowed) < until);
  }
  /** Aynı içerik bellekteyse hemen döner, soruluyorsa ona katılır. Formdan çıkılırsa ya da sunucu dinleniyorsa null döner. */
  request(spec: Spec, seat: Seat, asked: boolean): Promise<Outcome | null> {
    const held = this.answer(spec.key), made = this.#o.clock.now();
    if (held) return Promise.resolve(held);
    if (!asked && this.resting) return Promise.resolve(null);
    return new Promise((resolve) => {
      const same = this.#find(spec.key);
      const job: Job = same ?? { ...spec, asked, made, seats: new Map(), halt: () => {}, extend: () => {} };
      job.seats.set(seat, resolve);
      seat.asking = true;
      seat.leave = (stop) => {
        job.seats.delete(seat);
        resolve(null);
        if (!job.seats.size) this.#abandon(job, stop);
      };
      if (!same && asked) this.#queue.push(job);
      if (!same && !asked) {
        this.#dismiss(this.#latest);
        this.#latest = job;
      }
      if (same && asked && !same.asked) {
        same.asked = true;
        same.extend();
        if (this.#latest === same) {
          this.#latest = null;
          this.#queue.push(same);
        }
      }
      this.#pump();
    });
  }
  /** Bekleyenler sonuçsuz bırakılır. */
  #dismiss(job: Job | null) {
    for (const done of job?.seats.values() ?? []) done(null);
    job?.seats.clear();
  }
  /** Kimsenin beklemediği istek: sıradaysa hiç gönderilmez. Süren istek ancak kullanıcı vazgeçtiyse kesilir, yoksa sonucu belleğe girer. */
  #abandon(job: Job, stop: boolean) {
    if (this.#latest === job) this.#latest = null;
    this.#queue = this.#queue.filter((j) => j !== job);
    if (this.#running === job && stop) job.halt('cancelled');
  }
  /** Sunucunun hızına göre yazarken sorma sınırı. Dakikası dolan istekler sayılmaz. */
  get #pace() {
    const since = this.#o.clock.now() - LIMITS.window;
    this.#starts = this.#starts.filter((t) => t > since);
    return this.#speed !== null && this.#speed <= LIMITS.swift ? LIMITS.pace.fast : LIMITS.pace.slow;
  }
  /** Dakikanın hakkı azaldı. */
  get scarce() {
    const { most } = this.#pace;
    return this.#starts.length >= most * LIMITS.sparing;
  }
  /** Yazarken sorulacak isteğin başlayabileceği ilk an. */
  get #allowed() {
    const now = this.#o.clock.now(), { gap, most } = this.#pace;
    const last = this.#starts.at(-1) ?? -Infinity, first = this.#starts.length >= most ? this.#starts.at(-most)! + LIMITS.window : -Infinity;
    return Math.max(now, last + gap, first, this.#rest.until);
  }
  #pump() {
    if (this.#running) return;
    const { clock } = this.#o, now = clock.now();
    if (now < this.#rest.until) {
      // Bekleme süresince hiçbir istek çıkmaz ve sonraya yığılmaz.
      this.#dismiss(this.#latest);
      this.#latest = null;
      for (const job of this.#queue.splice(0)) this.#settle(job, { text: null, problem: resting(this.#rest.until - now), row: null, tokens: null, ms: 0, queue: 0, cached: false });
      return;
    }
    const asked = this.#queue.shift(), job = asked ?? this.#latest;
    if (!job) return;
    const from = asked ? now : this.#allowed;
    this.#wake?.();
    this.#wake = null;
    if (from > now) {
      this.#wake = clock.after(from - now, () => { this.#wake = null; this.#pump(); });
      return;
    }
    if (!asked) this.#latest = null;
    void this.#run(job);
  }
  /** Yan işin hatası yanıtı düşürmez, kuyruğu durdurmaz. */
  #guarded<T>(step: () => T): T | null {
    try {
      return step();
    } catch (error) {
      this.#o.log?.('öneri', kindOf(error));
      return null;
    }
  }
  #settle(job: Job, outcome: Outcome) {
    for (const done of job.seats.values()) done(outcome);
    job.seats.clear();
  }

  async #run(job: Job) {
    const { clock, book, access } = this.#o, control = new AbortController(), started = clock.now(), epoch = this.#epoch, { url, model } = this.#ai();
    let why: 'timeout' | 'cancelled' | null = null;
    job.halt = (reason) => { why ??= reason; control.abort(); };
    const late = () => job.halt('timeout');
    let stop = clock.after(job.asked ? LIMITS.askedWait : LIMITS.autoWait, late);
    job.extend = () => { stop(); stop = clock.after(Math.max(0, started + LIMITS.askedWait - clock.now()), late); };
    this.#running = job;
    if (!job.asked) this.#starts.push(started);

    let end: AiEnd = 'error', problem: string | null = null, raw: string | null = null, tokens: Tokens | null = null, sent = false;
    const known = this.#guarded(() => book.shapeOf(url, model)), shape = known ?? 'schema';
    try {
      const server = await access();
      if (server && !control.signal.aborted) {
        const bodies = chatBodies(model, job.prompt, job.most ?? LIMITS.answer);
        sent = true;
        // Aynı istek başka biçimle yinelenmez. Biçim tanınmadıysa öğrenilir, sonraki istek sade gider.
        const answer = chatAnswer(await callAi(this.#o.fetch ?? globalThis.fetch, server, 'chat/completions', { body: shape === 'plain' ? bodies.plain : bodies.shaped, signal: control.signal }));
        tokens = answer.tokens ?? { input: job.tokens, output: guessTokens(answer.text), guessed: true };
        this.#speed = Math.max(0, clock.now() - started);
        if (job.check(answer.text)) raw = answer.text;
        else {
          end = 'broken';
          problem = PROBLEMS.broken;
          this.#cool(0);
        }
        this.#barred = false;
        if (!known) this.#guarded(() => book.setShape(url, model, shape));
      } else end = 'cancelled';
    } catch (error) {
      if (why === 'cancelled') end = 'cancelled';
      else if (why === 'timeout' || (error instanceof AiError && error.late)) {
        end = 'timeout';
        problem = PROBLEMS.timeout;
        this.#speed = null;
        this.#cool(0);
      } else if (error instanceof AiError) {
        const refused = [400, 422].includes(error.status), learns = !known && shape === 'schema' && (refused || [500, 501].includes(error.status));
        problem = learns && refused ? PROBLEMS.shape : error.message;
        if (learns) this.#guarded(() => book.setShape(url, model, 'plain'));
        if (error.aboutKey) this.#barred = true;
        else if (!(learns && refused)) this.#cool(error.wait);
      } else {
        this.#o.log?.('öneri', kindOf(error));
        problem = PROBLEMS.broken;
        this.#cool(0);
      }
    } finally {
      stop();
    }
    if (raw !== null) this.#rest = { until: 0, count: 0 };

    const ms = Math.max(0, clock.now() - started), { place, parts, prompts, scanned, sent: issues, labels, prefs, shortened } = job.row;
    const text: string | null = raw, about = (text === null ? null : this.#guarded(() => job.row.job(text))) ?? { job: parts[0]!, end, iid: null };
    const row = sent ? this.#guarded(() => book.add({ at: started, ms, place, parts, scanned, sent: issues, labels, prefs, records: 1, shortened, tokens, ...about }, prompts)) : null;
    const outcome: Outcome = { text: raw, problem, row, tokens, ms, queue: Math.max(0, started - job.made), cached: false };
    if (raw !== null && epoch === this.#epoch) {
      this.#cache.set(job.key, { at: clock.now(), outcome });
      if (this.#cache.size > LIMITS.cache) this.#cache.delete(this.#cache.keys().next().value!);
    }
    this.#running = null;
    this.#settle(job, outcome);
    this.#pump();
  }
  /** Geçici hata: 1, 2, sonra 5 dakika. Sunucu daha uzun istediyse o geçerlidir. Süre dolunca kendiliğinden denenmez. */
  #cool(wait: number) {
    const { count } = this.#rest, least = LIMITS.rests[Math.min(count, LIMITS.rests.length - 1)]!;
    this.#rest = { until: this.#o.clock.now() + Math.max(least, wait), count: count + 1 };
  }

  /** Bekleyenleri ve bellekteki yanıtları bırakır. Sunucunun dinlenmesi sürer. */
  clear() {
    this.#epoch++;
    for (const job of [...this.#queue, this.#latest]) this.#dismiss(job);
    this.#running?.halt('cancelled');
    this.#queue = [];
    this.#latest = null;
    this.#wake?.();
    this.#wake = null;
    this.#cache.clear();
  }
  /** Bağlantı ya da ayar değişti: önceki sunucudan kalan bekleme, hız ve ret de geçersizdir. */
  reset() {
    this.clear();
    this.#barred = false;
    this.#speed = null;
    this.#rest = { until: 0, count: 0 };
  }
}
