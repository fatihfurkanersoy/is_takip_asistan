// Çalışma Günlüğü’nde ve Hızlı ekle’de istenen öneri. Kayıt, süre ve elle seçim bu kuyruğu hiç beklemez.
// Pencerelerin hepsi buradan geçer: aynı anda tek istek, yazarken bütçe, geçici hatada bekleme, aynı içerik için tek çağrı.
import { createHash } from 'node:crypto';
import { issuePref, relevant, titlePref, wordPrefs, type NewPref, type Pref } from '../core/ai-memory.ts';
import type { AiEnd, AiPlace, Tokens } from '../core/ai-log.ts';
import { promptVersion, type PromptId, type Prompts } from '../core/ai-prompts.ts';
import { compose, guessTokens, judge, readAnswer, type Answer, type Composed, type Part, type Subject, type Verdict } from '../core/assist.ts';
import { LIMITS } from '../core/assist-limits.ts';
import { parseAnswer, trialQuestion } from '../core/brief.ts';
import { Refusal } from '../core/commands.ts';
import { dayAt } from '../core/dates.ts';
import { parseIssue, sameIssue } from '../core/gitlab.ts';
import { newId } from '../core/ids.ts';
import { issueFormUrl } from '../core/issue-form.ts';
import { clearMatch, GROUPS, groupLabels, isAskable, isMeaningful, issueIn, normalText, rank, searchIssues, shortlist, usualLead, type PoolIssue, type Ranked } from '../core/match.ts';
import type { Id, WorkLink } from '../core/model.ts';
import { noteQuestions } from '../core/notes.ts';
import type { FullPool } from '../core/pool.ts';
import type { Advice, AdviceEnd, AiContext, Ask, DraftCheck, FoundIssues, Trial } from '../core/protocol.ts';
import { clean } from '../core/text.ts';
import type { AiBook } from './ai-book.ts';
import { AiError, callAi, chatAnswer, chatBodies, type Prompt, type Server } from './ai-client.ts';
import type { Clock } from './clock.ts';
import type { IssuePool } from './issue-pool.ts';
import type { Fetch } from './outside.ts';
import type { Records } from './records.ts';

interface Options {
  records: Records; book: AiBook; clock: Clock; pool: Pick<IssuePool, 'look' | 'fresh' | 'opened'>;
  /** Özetlerle aynı sunucu. Bağlantı kapalıysa null. */
  access: () => Promise<Server | null>;
  /** Varsayılan tarayıcı. Açılamazsa hata verir. */
  open: (url: string) => Promise<void>;
  fetch?: Fetch; log?: (where: string, error: unknown) => void;
}
/** Bir formun beklediği yer. Yerinden kalkan forma sonuç verilmez. */
interface Seat {
  over: boolean;
  /** Bir isteği bekliyor. */
  asking: boolean;
  leave: (stop: boolean) => void;
}
/** Biten isteğin sonucu. `row` işlem geçmişindeki satırıdır. */
interface Outcome { text: string | null; problem: string | null; row: Id | null; tokens: Tokens | null; ms: number }
interface Job {
  key: string; prompt: Prompt; tokens: number;
  /** Kullanıcı mı istedi? Yalnız yazarken sorulanlar bütçeye girer. */
  asked: boolean;
  seats: Map<Seat, (outcome: Outcome | null) => void>;
  /** Ham yanıt kabul edilebilir mi? */
  check: (raw: string) => boolean;
  /** Geçmişe yazılacak satır. Metin içermez. */
  row: { job: (raw: string) => { job: PromptId; end: AiEnd; iid: number | null }; place: AiPlace; parts: PromptId[]; prompts: Partial<Prompts>; scanned: number; sent: number; labels: number; prefs: number; shortened: boolean };
  halt: (why: 'timeout' | 'cancelled') => void;
  /** Kullanıcı süren isteğe katılınca bekleme uzar. */
  extend: () => void;
}
/** Verilmiş öneri. Kullanıcı kabul edince neyin önerildiği buradan doğrulanır, bellekte kalır. */
interface Given { row: Id | null; scope: string; place: AiPlace; text: string; projectId: Id | null; issues: PoolIssue[]; sent: number[]; fix: string | null; words: NewPref[]; scanned: number }

const GIVEN = 60, SHOWN = 8;
/** Hatanın metni günlükten ya da modelin yanıtından parça taşıyabilir. Hata kaydına yalnız türü gider. */
const kindOf = (error: unknown) => (error instanceof Error ? [error.name, (error as { code?: unknown }).code].filter(Boolean).join(' ') : 'bilinmeyen hata');
const CONNECT = 'Önce Ayarlar’dan yapay zekâyı bağla.', NOTHING = { issue: null, near: [], none: false } satisfies Verdict;
const PROBLEMS = { timeout: 'Yanıt gelmedi.', broken: 'Model beklenen biçimde yanıt vermedi.', shape: 'Model isteğin biçimini kabul etmedi. Yeniden dene.', big: 'Bu istek modelin sınırına sığmıyor.' };

export class Assist {
  #o: Options;
  #seats = new Map<string, Seat>();
  #running: Job | null = null;
  /** Kullanıcının istedikleri sırayla, yazarken sorulanın ise yalnız en yenisi bekler. */
  #queue: Job[] = [];
  #latest: Job | null = null;
  #wake: (() => void) | null = null;
  #starts: number[] = [];
  #cache = new Map<string, { at: number; outcome: Outcome }>();
  #given = new Map<Id, Given>();
  /** Geçici hatadan sonra hiçbir istek bu andan önce başlamaz. */
  #rest = { until: 0, count: 0 };
  /** Sunucu anahtarı kabul etmedi. Ayar değişene ya da kullanıcı kendisi deneyene kadar yazarken sorulmaz. */
  #barred = false;
  /** Ayar, hesap, bağlam ya da kayıtların kendisi değişince artar; eskisinden kalan yanıt kullanılmaz. */
  #epoch = 0;
  #signature = '';

  constructor(options: Options) {
    this.#o = options;
    this.#signature = this.#sign();
    options.records.onRestore(() => this.clear());
  }
  get #ai() {
    return this.#o.records.settings.ai;
  }
  get #home() {
    const { records } = this.#o, { on, url, project } = records.settings.gitlab;
    return on && url && project && !records.demo ? { url, project } : null;
  }
  get #usable() {
    return this.#ai.on && !!this.#ai.model && !this.#o.records.demo;
  }

  // Öneri

  advise(ask: Ask): Promise<Advice | null> {
    return this.#seated(ask.form, ask.asked, (seat, free) => this.#advise(ask, seat, free));
  }
  cancel(form: string, stop: boolean) {
    const seat = this.#seats.get(form);
    if (!seat) return;
    this.#seats.delete(form);
    seat.over = true;
    seat.leave(stop);
  }
  /**
   * Forma yeni bir yer açar, eskisinin sonucu artık gösterilmez. Eskisi bir isteği bekliyorsa `free` çağrılana kadar
   * bırakılmaz: yeni istek de aynı içeriği soruyorsa süren iş kesilmez, ona katılınır.
   */
  async #seated<T>(form: string, stop: boolean, work: (seat: Seat, free: () => void) => Promise<T>): Promise<T> {
    const old = this.#seats.get(form), seat: Seat = { over: false, asking: false, leave: () => {} };
    this.#seats.set(form, seat);
    let held = !!old?.asking;
    const free = () => { if (held) old!.leave(stop); held = false; };
    if (old) old.over = true;
    if (old && !held) old.leave(stop);
    try {
      return await work(seat, free);
    } finally {
      free();
      if (this.#seats.get(form) === seat) this.#seats.delete(form);
    }
  }

  async #advise(ask: Ask, seat: Seat, free: () => void): Promise<Advice | null> {
    const { asked, want, place } = ask, { clock, pool, records } = this.#o, epoch = this.#epoch;
    if (!this.#usable) return asked ? this.#sorry(CONNECT) : null;
    if (!asked && (!this.#ai.typing || !isAskable(ask.text))) return null;
    // Yazarken son tuştan sonra beklenir. Kullanıcı istediyse önce eldeki iş bilgisi eskimiş mi diye bakılır.
    if (!asked) await new Promise<void>((go) => { const stop = clock.after(LIMITS.quiet, go); seat.leave = () => { stop(); go(); }; });
    else if (want !== 'text') await pool.fresh();
    if (seat.over || epoch !== this.#epoch) return null;

    const text = normalText(ask.text), now = pool.look(), { state } = records.store, project = state.projects[ask.projectId ?? ''] ?? null;
    const named = want === 'issue' ? this.#named(ask.text, now) : null;
    if (named) return this.#give(ask, now, { row: null, verdict: { ...NOTHING, issue: named } });
    if (!isMeaningful(text)) return this.#give(ask, now, { row: null });

    const prefs = this.#ai.remember ? this.#o.book.prefs(now.scope) : [], ranked = this.#rank(text, now, ask.projectId, prefs);
    const clear = want === 'issue' ? clearMatch(text, ranked) : null;
    if (clear) return this.#give(ask, now, { row: null, verdict: { ...NOTHING, issue: clear.issue } });

    const { drafts, wording, examples } = this.#ai, short = now.known ? shortlist(ranked) : [], alone = place === 'quick';
    const full: Part[] = [...(short.length ? ['match' as const] : []), ...(now.known && drafts && !alone ? ['issue' as const] : []), ...(wording && !alone ? ['text' as const] : [])];
    const subject: Subject = {
      text, project: project?.name ?? null, issues: short.map((r) => r.issue), labels: groupLabels(now.issues),
      prefs: relevant(prefs, text, new Set(now.issues.filter((i) => !i.done).map((i) => i.iid)), ask.projectId, examples), ...(ask.avoid && { avoid: ask.avoid }),
    };
    const ofText: Part[] = wording ? ['text'] : [], parts = want === 'text' ? ofText : want === 'draft' ? (['issue'] as Part[]) : full;
    const spec = (p: Part[]) => (p.length ? this.#spec(p, subject, ranked, now, place === 'quick' ? 'quick' : 'log') : null);
    // Aynı metin zaten bütün olarak sorulduysa yazım için ikinci istek gönderilmez.
    const whole = want === 'text' && ofText.length ? spec(full) : null, known = whole && whole !== 'big' && (this.#answer(whole.key) || this.#find(whole.key)) ? whole : null;
    const job = known ?? spec(parts);
    if (!job || job === 'big') return job ? (asked ? this.#sorry(PROBLEMS.big) : null) : this.#give(ask, now, { row: null, verdict: { ...NOTHING, none: want === 'issue' && now.known && !short.length } });

    const asking = this.#request(job, seat, asked);
    free();
    const outcome = await asking;
    // Bu arada form değiştiyse, kapandıysa ya da başka hesaba geçildiyse sonuç hiçbir yere gitmez.
    if (!outcome || seat.over || epoch !== this.#epoch) return null;
    if (outcome.text === null) return asked ? this.#sorry(outcome.problem ?? PROBLEMS.broken) : null;
    const answer = readAnswer(outcome.text, job.parts, subject)!, fresh = pool.look();
    if (fresh.scope !== now.scope) return null;
    const verdict = !job.parts.includes('match') ? { ...NOTHING, none: want !== 'text' && now.known } : judge(answer, this.#rank(text, fresh, ask.projectId, prefs));
    this.#o.book.used(now.scope, job.used);
    return this.#give(ask, fresh, { row: outcome.row, verdict, answer, sent: job.parts.includes('match') ? subject.issues.map((i) => i.iid) : [] });
  }
  #rank(text: string, pool: FullPool, projectId: Id | null, prefs: Pref[]) {
    return rank(text, pool, { projects: Object.values(this.#o.records.store.state.projects), projectId, prefs });
  }
  /** Metinde açıkça yazılan numara ya da adres. Bilinmeyen iş de seçilebilir, adı boş kalır. */
  #named(text: string, { issues, others }: FullPool): PoolIssue | null {
    const typed = issueIn(text), link = typed && parseIssue(typed, this.#o.records.store.state, this.#home);
    if (!link) return null;
    return [...issues, ...others].find((i) => sameIssue(i.link, link)) ?? bare(link);
  }
  #sorry(problem: string): Advice {
    return { id: newId(this.#o.clock.now()), issue: null, near: [], draft: null, text: null, problem };
  }
  /** Kararı ekrana gidecek öneriye çevirir. Yazarken gösterilecek bir şey yoksa null. */
  #give(ask: Ask, pool: FullPool, { row, verdict = NOTHING, answer = null, sent = [] }: { row: Id | null; verdict?: Verdict; answer?: Answer | null; sent?: number[] }): Advice | null {
    const { issue, near, none } = verdict, { state } = this.#o.records.store, project = state.projects[ask.projectId ?? ''] ?? null, before = clean(ask.text);
    const wantsDraft = ask.place !== 'quick' && this.#ai.drafts && !!this.#home && (ask.want === 'draft' || (none && ask.want === 'issue'));
    const title = answer?.title ?? null;
    // Başlık gelmediyse yalnız alışılmış başlangıç verilir, eksik olduğu da söylenir. Yazarken yarım taslak çıkmaz.
    const draft = wantsDraft && (title || ask.asked) ? { title: title ?? usualLead(pool, project).trimEnd(), partial: !title, labels: answer?.labels ?? { S1: null, S2: null, S3: null }, choices: groupLabels(pool.issues) } : null;
    const text = answer?.text ? withEnd(before, answer.text) : null;
    if (!ask.asked && !issue && !near.length && !draft && !text) return null;
    const id = newId(this.#o.clock.now()), place = ask.place === 'quick' ? 'quick' : 'log';
    this.#given.set(id, {
      row, scope: pool.scope, place, text: normalText(ask.text), projectId: ask.projectId, issues: [...(issue ? [issue] : []), ...near], sent, fix: text, words: text ? wordPrefs(before, text) : [], scanned: pool.issues.filter((i) => !i.done).length,
    });
    if (this.#given.size > GIVEN) this.#given.delete(this.#given.keys().next().value!);
    if (row && ask.asked) this.#o.book.end(row, 'seen');
    return { id, issue, near, draft, text, problem: null };
  }

  // Kuyruk

  #spec(parts: Part[], subject: Subject, ranked: Ranked[], pool: FullPool, place: AiPlace, prompts: Partial<Prompts> = this.#ai.prompts) {
    const { url, model } = this.#ai, composed: Composed | null = compose(parts, subject, prompts, { capacity: this.#capacity.capacity ?? 0, shortenAt: this.#ai.shorten ? this.#ai.shortenAt : 0 });
    if (!composed) return 'big' as const;
    const read = (raw: string) => readAnswer(raw, parts, subject);
    return {
      parts, used: composed.prefs.map((p) => p.id), key: digest(pool.scope, url, model, promptVersion(prompts, parts), composed.system, composed.user), prompt: composed, tokens: composed.tokens, check: (raw: string) => read(raw) !== null,
      row: {
        place, parts, prompts, scanned: pool.issues.filter((i) => !i.done).length, sent: parts.includes('match') ? subject.issues.length : 0, labels: composed.labels, prefs: composed.prefs.length, shortened: composed.shortened,
        job(raw: string) {
          const a = read(raw)!, v = a.match ? judge(a, ranked) : NOTHING, found = v.issue || v.near.length;
          const job: PromptId = found ? 'match' : a.title && parts.includes('issue') ? 'issue' : a.text ? 'text' : parts[0]!;
          return { job, end: (found || a.title || a.text ? 'ready' : 'nothing') as AiEnd, iid: v.issue?.iid ?? null };
        },
      },
    };
  }
  #answer(key: string): Outcome | null {
    const held = this.#cache.get(key);
    if (held && this.#o.clock.now() - held.at < LIMITS.cacheFor) return held.outcome;
    this.#cache.delete(key);
    return null;
  }
  /** Süren ya da sırada bekleyen istek. */
  #find(key: string): Job | null {
    return [this.#running, ...this.#queue, this.#latest].find((j) => j?.key === key) ?? null;
  }
  /** Aynı içerik bellekteyse hemen döner, soruluyorsa ona katılır. Formdan çıkılırsa null döner. */
  #request(spec: Pick<Job, 'key' | 'prompt' | 'tokens' | 'check' | 'row'>, seat: Seat, asked: boolean): Promise<Outcome | null> {
    const held = this.#answer(spec.key);
    if (held) return Promise.resolve(held);
    if (!asked && (this.#barred || this.#o.clock.now() < this.#rest.until)) return Promise.resolve(null);
    return new Promise((resolve) => {
      const same = this.#find(spec.key);
      const job: Job = same ?? { ...spec, asked, seats: new Map(), halt: () => {}, extend: () => {} };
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
  /** Yazarken sorulacak isteğin başlayabileceği ilk an. */
  get #allowed() {
    const now = this.#o.clock.now();
    this.#starts = this.#starts.filter((t) => t > now - LIMITS.window);
    const last = this.#starts.at(-1) ?? -Infinity, first = this.#starts.length >= LIMITS.perWindow ? this.#starts.at(-LIMITS.perWindow)! + LIMITS.window : -Infinity;
    return Math.max(last + LIMITS.gap, first);
  }
  #pump() {
    if (this.#running) return;
    const { clock } = this.#o, now = clock.now();
    if (now < this.#rest.until) {
      // Bekleme süresince hiçbir istek çıkmaz ve sonraya yığılmaz.
      this.#dismiss(this.#latest);
      this.#latest = null;
      for (const job of this.#queue.splice(0)) this.#settle(job, { text: null, problem: resting(this.#rest.until - now), row: null, tokens: null, ms: 0 });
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
    const { clock, book, access } = this.#o, control = new AbortController(), started = clock.now(), epoch = this.#epoch, { url, model } = this.#ai;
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
        const bodies = chatBodies(model, job.prompt, LIMITS.answer);
        sent = true;
        // Aynı istek başka biçimle yinelenmez. Biçim tanınmadıysa öğrenilir, sonraki istek sade gider.
        const answer = chatAnswer(await callAi(this.#o.fetch ?? globalThis.fetch, server, 'chat/completions', { body: shape === 'plain' ? bodies.plain : bodies.shaped, signal: control.signal }));
        tokens = answer.tokens ?? { input: job.tokens, output: guessTokens(answer.text), guessed: true };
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
    const outcome: Outcome = { text: raw, problem, row, tokens, ms };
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

  // Sonuç

  /** Bağlanan ya da uygulanan öneri ancak kayıtta gerçekten görünüyorsa sayılır ve öğrenilir. */
  settle(id: Id | null, end: AdviceEnd, record: Id | null) {
    const { book, records, pool, clock } = this.#o, { state } = records.store, given = this.#given.get(id ?? '');
    if (!this.#usable) return;
    if (end === 'skipped') return void (given?.row && book.end(given.row, 'skipped'));
    const saved = record ? (state.workEntries[record] ?? state.tasks[record]) : undefined;
    if (!saved) return;
    if (end === 'applied') {
      if (!given?.fix || clean(saved.title) !== clean(given.fix)) return;
      if (given.row) book.end(given.row, 'applied', { job: 'text' });
      return book.learn(given.scope, given.words);
    }
    if (!saved.link) return;
    const link: WorkLink = saved.link, now = pool.look(), offered = given?.issues.find((i) => sameIssue(i.link, link));
    // Elle seçilen iş de açık bir onaydır, tercih olur; yapay zekânın önerisi olmadığı için geçmişe yazılmaz.
    const issue = offered ?? now.issues.find((i) => sameIssue(i.link, link));
    if (offered && given) {
      if (given.row) book.end(given.row, 'linked', { job: 'match', iid: offered.iid });
      else {
        book.add({
          at: clock.now(), job: 'match', place: given.place, end: 'linked', ms: 0, parts: ['match'], scanned: given.scanned, sent: 0, labels: 0, prefs: 0, records: 1, shortened: false, tokens: null, iid: offered.iid,
        }, this.#ai.prompts);
      }
    }
    if (issue?.title) book.learn(now.scope, [issuePref(saved.title, issue)]);
  }

  /** Taslaktan önce en güncel yerel bilgiye bakar. Modelin zaten elediği iş yeniden öne sürülmez, model yeniden çağrılmaz. */
  async checkDraft(id: Id): Promise<DraftCheck> {
    const { pool, book } = this.#o, fresh = await pool.fresh(), given = this.#given.get(id), now = pool.look();
    if (!given || given.scope !== now.scope) return { issues: [], fresh };
    if (given.row) book.end(given.row, 'seen');
    const found = this.#rank(given.text, now, given.projectId, book.prefs(now.scope)).filter((r) => r.strong && r.cover >= 0.7 && !given.sent.includes(r.issue.iid));
    return { issues: found.slice(0, 3).map((r) => r.issue), fresh };
  }
  /** Formu tarayıcıda açar, göndermez. Kayıt, süre ve kutu değişmez. */
  async openForm(title: string, id: Id | null, sure: boolean): Promise<DraftCheck & { opened: boolean }> {
    const home = this.#home, { pool, book, log } = this.#o;
    if (!home) throw new Refusal('Önce Ayarlar’dan GitLab projesini bağla.');
    const check = id && !sure ? await this.checkDraft(id) : { issues: [], fresh: true };
    if (check.issues.length) return { ...check, opened: false };
    try {
      await this.#o.open(issueFormUrl(home, title));
    } catch (error) {
      log?.('tarayıcı', kindOf(error));
      throw new Refusal('Tarayıcı açılamadı.');
    }
    pool.opened();
    const given = this.#given.get(id ?? '');
    if (given && this.#usable) {
      if (given.row) book.end(given.row, 'opened', { job: 'issue' });
      book.learn(given.scope, [titlePref(clean(title), given.projectId)]);
    }
    return { ...check, opened: true };
  }

  /** Elle arama. Yapay zekâ ya da GitLab kapalıyken de eldeki işlerle çalışır. */
  async find(text: string, look: boolean): Promise<FoundIssues> {
    const { pool, records } = this.#o;
    if (look) await pool.fresh();
    const now = pool.look(), { state } = records.store, all = [...now.issues, ...now.others], typed = clean(text);
    if (!typed) {
      const used = Object.values(state.workEntries).filter((w) => w.link).sort((a, b) => b.updatedAt - a.updatedAt).map((w) => all.find((i) => sameIssue(i.link, w.link)) ?? { ...bare(w.link!), title: w.title });
      const seen = new Set<string>(), first = [...used, ...all.filter((i) => !i.done && i.tie !== 'team')].filter((i) => !seen.has(i.link.url) && seen.add(i.link.url));
      return { issues: first.slice(0, SHOWN), more: 0 };
    }
    const link = parseIssue(issueIn(typed) ?? typed, state, this.#home), exact = link && (all.find((i) => sameIssue(i.link, link)) ?? bare(link));
    const found = searchIssues(typed, all).filter((i) => !exact || !sameIssue(i.link, exact.link)), issues = [...(exact ? [exact] : []), ...found];
    return { issues: issues.slice(0, SHOWN), more: Math.max(0, issues.length - SHOWN) };
  }

  // Ayarlar

  get #capacity(): Pick<AiContext, 'capacity' | 'from'> {
    const { capacity, url, model } = this.#ai, told = this.#o.book.sizeOf(url, model);
    return capacity ? { capacity, from: 'user' } : { capacity: told, from: told ? 'server' : null };
  }
  context(): AiContext {
    return { ...this.#capacity, last: this.#o.book.log.last, answers: this.#cache.size };
  }
  /** Kaydedilmemiş yönergeyi dener. Aynı kuyruktan geçer; kayıt, tercih ve iş oluşturmaz. */
  async tryPrompt(id: PromptId, prompt: string, sample: string): Promise<Trial> {
    const text = normalText(sample), prompts = { ...this.#ai.prompts, [id]: prompt }, epoch = this.#epoch;
    if (!this.#usable) throw new Refusal(CONNECT);
    if (!isMeaningful(text)) throw new Refusal('Denemek için kısa bir örnek yaz.');
    const trial = this.#trial(id, text, prompts);
    if (typeof trial === 'string') throw new Refusal(trial);
    const outcome = await this.#seated('deneme', true, (seat, free) => {
      const asking = this.#request(trial.spec, seat, true);
      free();
      return asking;
    });
    if (!outcome || epoch !== this.#epoch) throw new Refusal('Deneme bırakıldı.');
    if (outcome.text === null) throw new Refusal(outcome.problem ?? PROBLEMS.timeout);
    return { lines: trial.lines(outcome.text), tokens: outcome.tokens, ms: outcome.ms };
  }
  #trial(id: PromptId, text: string, prompts: Partial<Prompts>): { spec: Pick<Job, 'key' | 'prompt' | 'tokens' | 'check' | 'row'>; lines: (raw: string) => string[] } | string {
    const { pool, records, clock } = this.#o, { state } = records.own, now = pool.look();
    if (id === 'match' || id === 'issue' || id === 'text') {
      const ranked = this.#rank(text, now, null, []), issues = shortlist(ranked).map((r) => r.issue);
      if (id === 'match' && !issues.length) return 'Denemek için GitLab’dan okunmuş bir iş gerekiyor.';
      const subject: Subject = { text, project: null, issues: id === 'text' ? [] : issues, labels: groupLabels(now.issues), prefs: [] }, spec = this.#spec([id], subject, ranked, now, 'settings', prompts);
      if (spec === 'big') return PROBLEMS.big;
      const name = (i: PoolIssue) => `#${i.iid} · ${i.title}`;
      return { spec, lines(raw) {
        const a = readAnswer(raw, [id], subject)!, said = issues.find((i) => i.iid === a.iid);
        if (id === 'text') return [a.text ?? 'Düzeltilecek bir şey yok'];
        if (id === 'issue') return [a.title ?? 'Başlık önerilmedi', ...GROUPS.flatMap((g) => a.labels[g] ?? [])];
        return a.match === 'none' ? ['Uygun iş yok'] : a.match === 'unsure' ? ['Emin değil', ...(said ? [name(said)] : [])] : [name(said!)];
      } };
    }
    const at = clock.now();
    const q = id === 'notes'
      ? { ...noteQuestions(state, { id: '', projectId: '', title: '', text, day: dayAt(at), meetingId: null, createdAt: at }, prompts)[0]!, lines(raw: string) {
        const found = this.read(parseAnswer(raw));
        return found && (found.length ? found.map((t) => t.title) : ['İş bulunamadı']);
      } }
      : { ...trialQuestion(id, text, prompts), lines(raw: string) { const line = this.read(raw); return line === null ? null : [line]; } };
    const { system, user, schema } = q, { url, model } = this.#ai, prompt = { system, user, schema };
    // Not sorusu bulduğu işi ikinci okumada yinelenmiş sayar, sonuç bir kez okunur.
    let shown: string[] | null = null;
    const read = (raw: string) => (shown ??= q.lines(raw));
    return {
      lines: (raw) => read(raw)!,
      spec: {
        key: digest('deneme', url, model, system, user), prompt, tokens: guessTokens(system + user), check: (raw) => read(raw) !== null,
        row: { job: () => ({ job: id, end: 'ready', iid: null }), place: 'settings', parts: [id], prompts, scanned: 0, sent: 0, labels: 0, prefs: 0, shortened: false },
      },
    };
  }

  #sign() {
    const { on, url, model, typing, drafts, wording, remember, examples, forget, capacity, shorten, shortenAt, prompts } = this.#ai, { gitlab } = this.#o.records.settings;
    return JSON.stringify([on, url, model, typing, drafts, wording, remember, examples, forget, capacity, shorten, shortenAt, prompts.match, prompts.issue, prompts.text, gitlab.on, gitlab.url, gitlab.project, this.#o.records.demo]);
  }
  /** Ayar değişince. Öneriyi etkilemeyen bir ayarsa süren iş bozulmaz. */
  apply() {
    if (this.#sign() !== this.#signature) this.reset();
  }
  /** Bağlantı yeniden kuruldu ya da öneriyi etkileyen bir ayar değişti: eskisinden kalan bekleme ve yanıt geçersizdir. */
  reset() {
    this.clear();
    this.#signature = this.#sign();
    this.#barred = false;
    this.#rest = { until: 0, count: 0 };
  }
  /** Bekleyen incelemeleri ve bellekteki önerileri bırakır. Sunucunun bekleme süresi, tercihler, geçmiş ve kayıtlar durur. */
  clear() {
    this.#epoch++;
    for (const form of [...this.#seats.keys()]) this.cancel(form, true);
    for (const job of [...this.#queue, this.#latest]) this.#dismiss(job);
    this.#running?.halt('cancelled');
    this.#queue = [];
    this.#latest = null;
    this.#wake?.();
    this.#wake = null;
    this.#cache.clear();
    this.#given.clear();
  }
}

const digest = (...parts: string[]) => createHash('sha256').update(parts.join('\n\0')).digest('hex');
/** Adı bilinmeyen iş. */
const bare = ({ project, iid, url }: WorkLink): PoolIssue => ({ iid, title: '', link: { project, iid, url }, labels: [], tie: 'team', people: [], done: false, at: 0, projectId: null });
/** Kullanıcının sona koyduğu nokta düzeltmede de kalır. */
const withEnd = (before: string, after: string) => { const end = /[.!?…]+$/.exec(before)?.[0] ?? ''; return end && !/[.!?…]$/.test(after) ? after + end : after; };
const resting = (left: number) => `Az önce yanıt alınamadı. ${left > 90_000 ? `${Math.ceil(left / 60_000)} dk` : `${Math.ceil(left / 1000)} sn`} sonra yeniden denenebilir.`;
