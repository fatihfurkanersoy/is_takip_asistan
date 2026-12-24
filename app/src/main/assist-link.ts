// Çalışma Günlüğü’nde ve Hızlı ekle’de istenen öneri. Kayıt, süre ve elle seçim bunu hiç beklemez.
// Önce eldeki işlere bakılır, model bağlıysa adayları o değerlendirir. Model kapalıyken, yanıt vermeyince ya da iki saniye dolunca yerel sonuç geçerlidir.
import { createHash } from 'node:crypto';
import { issuePref, relevant, titlePref, wordPrefs, type NewPref, type Pref } from '../core/ai-memory.ts';
import type { AiEnd, AiPlace } from '../core/ai-log.ts';
import { promptVersion, type PromptId, type Prompts } from '../core/ai-prompts.ts';
import { compose, guess, guessTokens, judge, readAnswer, undecided, type Answer, type Composed, type Part, type Subject, type Verdict } from '../core/assist.ts';
import { LIMITS } from '../core/assist-limits.ts';
import { parseAnswer, trialQuestion } from '../core/brief.ts';
import { Refusal } from '../core/commands.ts';
import { dayAt } from '../core/dates.ts';
import { parseIssue, sameIssue } from '../core/gitlab.ts';
import { newId } from '../core/ids.ts';
import { issueFormUrl } from '../core/issue-form.ts';
import { bareIssue, clearMatch, endingOf, GROUPS, groupLabels, isAskable, isMeaningful, isSolid, issueIn, normalText, rank, searchIssues, shortlist, usualLead, type PoolIssue, type Ranked } from '../core/match.ts';
import type { Id, WorkLink } from '../core/model.ts';
import { noteQuestions } from '../core/notes.ts';
import type { FullPool } from '../core/pool.ts';
import type { Advice, AdviceBy, AdviceEnd, AiContext, Ask, DraftCheck, FindHow, FoundIssues, Trial } from '../core/protocol.ts';
import { clean } from '../core/text.ts';
import { AssistQueue, kindOf, newSeat, PROBLEMS, type Outcome, type QueueOptions, type Seat, type Spec } from './assist-queue.ts';
import type { IssuePool } from './issue-pool.ts';
import type { Records } from './records.ts';

interface Options extends QueueOptions {
  records: Records; pool: Pick<IssuePool, 'look' | 'fresh' | 'search' | 'opened'>;
  /** Varsayılan tarayıcı. Açılamazsa hata verir. */
  open: (url: string) => Promise<void>;
}
/** `later`: süre dolduğu için yerel sonuçla dönüldü, modelin yanıtı bunda beklenir. */
interface Form extends Seat { later: Promise<Advice | null> | null }
/** Verilmiş öneri. Kullanıcı kabul edince neyin önerildiği buradan doğrulanır, bellekte kalır. */
interface Given { row: Id | null; scope: string; place: AiPlace; text: string; projectId: Id | null; issues: PoolIssue[]; sent: number[]; fix: string | null; words: NewPref[]; scanned: number }
interface Findings { row?: Id | null; verdict?: Verdict; answer?: Answer | null; sent?: number[]; by?: AdviceBy; problem?: string | null; took?: Advice['took'] }

const GIVEN = 60, SHOWN = 8;
const CONNECT = 'Önce Ayarlar’dan yapay zekâyı bağla.';

export class Assist {
  #o: Options;
  #queue: AssistQueue;
  #forms = new Map<string, Form>();
  #given = new Map<Id, Given>();
  /** Ayar, hesap, bağlam ya da kayıtların kendisi değişince artar; eskisinden kalan yanıt kullanılmaz. */
  #epoch = 0;
  #signature = '';
  /** Yazma temposu: tuşların ortalama aralığı, modele sorulan son metin ve o sözcük bitmeden yazmaya devam edildiyse duraklamanın boyu. */
  #tempo = { form: '', at: -Infinity, beat: LIMITS.beat as number, sent: '' };

  constructor(options: Options) {
    this.#o = options;
    this.#queue = new AssistQueue(options, () => this.#ai);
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
    return this.#seated(ask.form, ask.asked, (form, free) => this.#advise(ask, form, free));
  }
  /** `pending` ile dönen önerinin asıl yanıtı. Metin değiştiyse, form kapandıysa ya da kaydedildiyse null döner. */
  async later(form: string): Promise<Advice | null> {
    const seat = this.#forms.get(form);
    if (!seat?.later) return null;
    const found = await seat.later;
    if (this.#forms.get(form) === seat) this.#forms.delete(form);
    return found;
  }
  cancel(form: string, stop: boolean) {
    const seat = this.#forms.get(form);
    if (!seat) return;
    this.#forms.delete(form);
    seat.over = true;
    seat.leave(stop);
  }
  /**
   * Forma yeni bir yer açar, eskisinin sonucu artık gösterilmez. Eskisi bir isteği bekliyorsa `free` çağrılana kadar
   * bırakılmaz: yeni istek de aynı içeriği soruyorsa süren iş kesilmez, ona katılınır.
   */
  async #seated<T>(form: string, stop: boolean, work: (seat: Form, free: () => void) => Promise<T>): Promise<T> {
    const old = this.#forms.get(form), seat: Form = { ...newSeat(), later: null };
    this.#forms.set(form, seat);
    let held = !!old?.asking;
    const free = () => { if (held) old!.leave(stop); held = false; };
    if (old) old.over = true;
    if (old && !held) old.leave(stop);
    try {
      return await work(seat, free);
    } finally {
      free();
      if (!seat.later && this.#forms.get(form) === seat) this.#forms.delete(form);
    }
  }
  /**
   * Son tuştan sonra ne kadar beklenecek? Sözcük tamamlanmışsa kısa, yarımsa uzun, yeni sözcüğe geçiliyorsa en uzundur. Anlaşılmıyorsa hızlı yazanda kısa, yavaş yazanda uzundur.
   * Çok yavaş yazana sözcüğün ortasında bir kez sorulduysa aynı sözcükte daha uzun beklenir.
   */
  #quiet({ form, text }: Ask): number {
    const now = this.#o.clock.now(), old = this.#tempo, same = old.form === form, gap = now - old.at;
    const beat = !same ? LIMITS.beat : gap < LIMITS.beatMost ? old.beat * 0.8 + gap * 0.2 : old.beat, slow = beat > LIMITS.beatSlow;
    const inside = same && !!old.sent && text !== old.sent && text.startsWith(old.sent) && !/\s/.test(text.slice(old.sent.length));
    this.#tempo = { form, at: now, beat, sent: same ? old.sent : '' };
    const end = endingOf(text, this.#o.pool.look().issues);
    if (end === 'gap') return LIMITS.quiet;
    if (end === 'done' || (end === 'likely' && !slow)) return LIMITS.quietLeast;
    return Math.round(Math.max(end === 'half' ? LIMITS.quietMost : LIMITS.quietLeast, Math.min(slow && inside ? LIMITS.quiet : LIMITS.quietMost, beat * LIMITS.quietRatio)));
  }
  /** Süre dolarsa null. Kullanıcı kuyruğu ya da yavaş sunucuyu beklemez, iş arkada sürer. */
  #within<T>(until: number, work: Promise<T>): Promise<{ done: T } | null> {
    const { clock } = this.#o;
    return new Promise((go) => {
      const stop = clock.after(Math.max(0, until - clock.now()), () => go(null));
      void work.then((done) => { stop(); go({ done }); });
    });
  }

  async #advise(ask: Ask, seat: Form, free: () => void): Promise<Advice | null> {
    const { asked, want, place } = ask, { clock, pool, records } = this.#o, epoch = this.#epoch, finds = want === 'issue', start = clock.now();
    if (!this.#usable && !finds) return asked ? this.#sorry(CONNECT) : null;
    if (!asked && (!(place === 'quick' ? this.#ai.fill : this.#ai.typing) || !isAskable(ask.text))) return null;
    // Yazarken son tuştan sonra beklenir. Kullanıcı istediyse önce eldeki iş bilgisi eskimiş mi diye bakılır, eşleştirmede o bekleyiş de iki saniyeye dahildir.
    if (!asked) await new Promise<void>((go) => { const stop = clock.after(finds ? this.#quiet(ask) : LIMITS.quiet, go); seat.leave = () => { stop(); go(); }; });
    else if (want !== 'text') await pool.fresh(finds ? LIMITS.readShare : LIMITS.readWait);
    if (seat.over || epoch !== this.#epoch) return null;

    const text = normalText(ask.text), now = pool.look(), { state } = records.store, project = state.projects[ask.projectId ?? ''] ?? null, asking = clock.now(), wait = asking - start;
    const named = finds ? this.#named(ask.text, now) : null, took = { wait, queue: 0, model: null };
    if (named) return this.#give(ask, now, { verdict: { ...undecided, issue: named, sure: !named.done }, took });
    if (!isMeaningful(text)) return this.#give(ask, now, { took });

    const prefs = this.#usable && this.#ai.remember ? this.#o.book.prefs(now.scope) : [], ranked = this.#rank(text, now, ask, prefs);
    const clear = finds && clearMatch(ranked);
    if (clear || !this.#usable) return this.#give(ask, now, { verdict: guess(ranked), took });

    const { drafts, wording, examples } = this.#ai, short = now.known ? shortlist(ranked) : [], alone = place === 'quick';
    const full: Part[] = [...(short.length ? ['match' as const] : []), ...(now.known && drafts && !alone ? ['issue' as const] : []), ...(wording && !alone ? ['text' as const] : [])];
    const subject: Subject = {
      text, project: project?.name ?? null, issues: short.map((r) => r.issue), labels: groupLabels(now.issues),
      prefs: relevant(prefs, text, new Set(short.map((r) => r.issue.iid)), ask.projectId, examples), ...(ask.avoid && { avoid: ask.avoid }),
    };
    const ofText: Part[] = wording ? ['text'] : [], parts = want === 'text' ? ofText : want === 'draft' ? (['issue'] as Part[]) : full;
    const spec = (p: Part[]) => (p.length ? this.#spec(p, subject, ranked, now, alone ? 'quick' : 'log') : null);
    // Aynı metin zaten bütün olarak sorulduysa yazım için ikinci istek gönderilmez.
    const whole = want === 'text' && ofText.length ? spec(full) : null, job = whole && whole !== 'big' && this.#queue.knows(whole.key) ? whole : spec(parts);
    /** Modelden yanıt yokken eldeki bilginin söylediği. */
    const local = (more: Findings) => this.#give(ask, now, { verdict: finds ? guess(ranked) : undecided, took, ...more });
    if (job === 'big') return asked ? local({ by: 'silent', problem: PROBLEMS.big }) : local({ by: 'silent' });
    if (!job) return this.#give(ask, now, { verdict: { ...undecided, none: finds && now.known && !short.length }, took });

    if (!asked && this.#queue.resting && !this.#queue.knows(job.key)) return local({ by: 'silent' });
    if (!asked && finds) this.#tempo.sent = ask.text;
    const until = start + LIMITS.matchWait, hopeless = !asked && !this.#queue.soon(job.key, until), request = this.#queue.request(job, seat, asked);
    free();
    const finish = (outcome: Outcome | null, late: boolean): Advice | null => {
      // Bu arada form değiştiyse, kapandıysa ya da başka hesaba geçildiyse sonuç hiçbir yere gitmez.
      if (seat.over || epoch !== this.#epoch) return null;
      const spent = { wait, queue: outcome?.cached ? 0 : Math.max(0, clock.now() - asking - (outcome?.ms ?? 0)), model: outcome && !outcome.cached && outcome.text !== null ? outcome.ms : null };
      if (outcome?.text == null) return late && !asked ? null : local({ by: 'silent', took: spent, problem: asked ? (outcome?.problem ?? PROBLEMS.broken) : null });
      const answer = readAnswer(outcome.text, job.parts, subject)!, fresh = pool.look();
      if (fresh.scope !== now.scope) return null;
      const verdict = !job.parts.includes('match') ? { ...undecided, none: want !== 'text' && now.known } : judge(answer, this.#rank(text, fresh, ask, prefs));
      this.#o.book.used(now.scope, job.used);
      return this.#give(ask, fresh, { row: outcome.row, verdict: late ? { ...verdict, sure: false } : verdict, answer, sent: job.parts.includes('match') ? subject.issues.map((i) => i.iid) : [], by: 'model', took: spent });
    };
    if (!finds) return finish(await request, false);
    const outcome = hopeless ? null : await this.#within(until, request);
    if (outcome) return finish(outcome.done, false);
    if (seat.over || epoch !== this.#epoch) return null;
    seat.later = request.then((o) => finish(o, true));
    return local({ by: 'late' });
  }
  /** Günlükte açık olmayan işler de aranır: çalışma çoğu zaman iş kapandıktan sonra yazılır. Yeni görev açık olmayan işe bağlanmaz. */
  #rank(text: string, pool: FullPool, { projectId, place }: Pick<Ask, 'projectId' | 'place'>, prefs: Pref[]) {
    return rank(text, pool, { projects: Object.values(this.#o.records.store.state.projects), projectId, prefs, closed: place !== 'quick' });
  }
  /** Metinde açıkça yazılan numara ya da adres. Bilinmeyen iş de seçilebilir, adı boş kalır. */
  #named(text: string, { issues, others }: FullPool): PoolIssue | null {
    const typed = issueIn(text), link = typed && parseIssue(typed, this.#o.records.store.state, this.#home);
    if (!link) return null;
    return [...issues, ...others].find((i) => sameIssue(i.link, link)) ?? bareIssue(link);
  }
  #sorry(problem: string): Advice {
    return { id: newId(this.#o.clock.now()), issue: null, near: [], draft: null, text: null, problem, sure: false, by: 'silent', read: this.#o.pool.look().read, took: { wait: 0, queue: 0, model: null } };
  }
  /** Kararı ekrana gidecek öneriye çevirir. Yazarken gösterilecek bir şey yoksa null, yanıtı beklenen istek ise boş da olsa döner. */
  #give(ask: Ask, pool: FullPool, { row = null, verdict = undecided, answer = null, sent = [], by = 'local', problem = null, took = { wait: 0, queue: 0, model: null } }: Findings): Advice | null {
    const { issue, near, none, sure } = verdict, { state } = this.#o.records.store, project = state.projects[ask.projectId ?? ''] ?? null, before = clean(ask.text);
    const wantsDraft = this.#usable && ask.place !== 'quick' && this.#ai.drafts && !!this.#home && !problem && by !== 'late' && (ask.want === 'draft' || (none && ask.want === 'issue'));
    const title = answer?.title ?? null;
    // Başlık gelmediyse yalnız alışılmış başlangıç verilir, eksik olduğu da söylenir. Yazarken yarım taslak çıkmaz.
    const draft = wantsDraft && (title || ask.asked) ? { title: title ?? usualLead(pool, project).trimEnd(), partial: !title, labels: answer?.labels ?? { S1: null, S2: null, S3: null }, choices: groupLabels(pool.issues) } : null;
    const text = answer?.text ? withEnd(before, answer.text) : null;
    if (!ask.asked && by !== 'late' && !issue && !near.length && !draft && !text) return null;
    const id = newId(this.#o.clock.now()), place = ask.place === 'quick' ? 'quick' : 'log';
    this.#given.set(id, {
      row, scope: pool.scope, place, text: normalText(ask.text), projectId: ask.projectId, issues: [...(issue ? [issue] : []), ...near], sent, fix: text, words: text ? wordPrefs(before, text) : [], scanned: scannedIn(pool, place),
    });
    if (this.#given.size > GIVEN) this.#given.delete(this.#given.keys().next().value!);
    if (row && ask.asked) this.#o.book.end(row, 'seen');
    return { id, issue, near, draft, text, problem, sure, by, read: pool.read, took };
  }

  #spec(parts: Part[], subject: Subject, ranked: Ranked[], pool: FullPool, place: AiPlace, prompts: Partial<Prompts> = this.#ai.prompts): (Spec & { parts: Part[]; used: Id[] }) | 'big' {
    const { url, model } = this.#ai, composed: Composed | null = compose(parts, subject, prompts, { capacity: this.#capacity.capacity ?? 0, shortenAt: this.#ai.shorten ? this.#ai.shortenAt : 0 });
    if (!composed) return 'big';
    const read = (raw: string) => readAnswer(raw, parts, subject);
    return {
      parts, used: composed.prefs.map((p) => p.id), key: digest(pool.scope, url, model, promptVersion(prompts, parts), composed.system, composed.user), prompt: composed, tokens: composed.tokens, check: (raw) => read(raw) !== null,
      row: {
        place, parts, prompts, scanned: scannedIn(pool, place), sent: parts.includes('match') ? subject.issues.length : 0, labels: composed.labels, prefs: composed.prefs.length, shortened: composed.shortened,
        job(raw) {
          const a = read(raw)!, v = a.match ? judge(a, ranked) : undecided, found = v.issue || v.near.length;
          const job: PromptId = found ? 'match' : a.title && parts.includes('issue') ? 'issue' : a.text ? 'text' : parts[0]!;
          return { job, end: (found || a.title || a.text ? 'ready' : 'nothing') as AiEnd, iid: v.issue?.iid ?? null };
        },
      },
    };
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
    const ranked = this.#rank(given.text, now, { projectId: given.projectId, place: 'add' }, book.prefs(now.scope));
    const found = ranked.filter((r) => isSolid(r) && r.trust > 0 && (r.kin || r.cover >= 0.7) && !given.sent.includes(r.issue.iid));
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

  /** Elle arama. Yapay zekâ ya da GitLab kapalıyken de eldeki işlerle çalışır. `server` denince GitLab’ın kendisinde de aranır. */
  async find(text: string, how: FindHow): Promise<FoundIssues> {
    const { pool, records } = this.#o, typed = clean(text), asked = how === 'server' ? await pool.search(typed) : null;
    if (how === 'fresh') await pool.fresh();
    const now = pool.look(), { state } = records.store, all = [...now.issues, ...now.others], about = { read: now.read, problem: asked?.problem ?? null };
    if (!typed) {
      const used = Object.values(state.workEntries).filter((w) => w.link).sort((a, b) => b.updatedAt - a.updatedAt).map((w) => all.find((i) => sameIssue(i.link, w.link)) ?? { ...bareIssue(w.link!), title: w.title });
      const seen = new Set<string>(), first = [...used, ...all.filter((i) => !i.done && i.tie !== 'team')].filter((i) => !seen.has(i.link.url) && seen.add(i.link.url));
      return { ...about, issues: first.slice(0, SHOWN), more: 0 };
    }
    const link = parseIssue(issueIn(typed) ?? typed, state, this.#home), exact = link && (all.find((i) => sameIssue(i.link, link)) ?? bareIssue(link));
    // GitLab’ın bulduğu iş, yazılan sözcük eklerinden ayrılmışsa da gösterilir.
    const local = searchIssues(typed, all), more = now.issues.filter((i) => asked?.iids.includes(i.iid) && !local.includes(i));
    const found = [...local, ...more].filter((i) => !exact || !sameIssue(i.link, exact.link)), issues = [...(exact ? [exact] : []), ...found];
    return { ...about, issues: issues.slice(0, SHOWN), more: Math.max(0, issues.length - SHOWN) };
  }

  // Ayarlar

  get #capacity(): Pick<AiContext, 'capacity' | 'from'> {
    const { capacity, url, model } = this.#ai, told = this.#o.book.sizeOf(url, model);
    return capacity ? { capacity, from: 'user' } : { capacity: told, from: told ? 'server' : null };
  }
  context(): AiContext {
    return { ...this.#capacity, last: this.#o.book.log.last, answers: this.#queue.answers };
  }
  /** Kaydedilmemiş yönergeyi dener. Aynı kuyruktan geçer; kayıt, tercih ve iş oluşturmaz. */
  async tryPrompt(id: PromptId, prompt: string, sample: string): Promise<Trial> {
    const text = normalText(sample), prompts = { ...this.#ai.prompts, [id]: prompt }, epoch = this.#epoch;
    if (!this.#usable) throw new Refusal(CONNECT);
    if (!isMeaningful(text)) throw new Refusal('Denemek için kısa bir örnek yaz.');
    const trial = this.#trial(id, text, prompts);
    if (typeof trial === 'string') throw new Refusal(trial);
    const outcome = await this.#seated('deneme', true, (seat, free) => {
      const asking = this.#queue.request(trial.spec, seat, true);
      free();
      return asking;
    });
    if (!outcome || epoch !== this.#epoch) throw new Refusal('Deneme bırakıldı.');
    if (outcome.text === null) throw new Refusal(outcome.problem ?? PROBLEMS.timeout);
    return { lines: trial.lines(outcome.text), tokens: outcome.tokens, ms: outcome.ms };
  }
  #trial(id: PromptId, text: string, prompts: Partial<Prompts>): { spec: Spec; lines: (raw: string) => string[] } | string {
    const { pool, records, clock } = this.#o, { state } = records.own, now = pool.look();
    if (id === 'match' || id === 'issue' || id === 'text') {
      const ranked = this.#rank(text, now, { projectId: null, place: 'add' }, []), issues = shortlist(ranked).map((r) => r.issue);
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
    const { on, url, model, typing, fill, drafts, wording, remember, examples, forget, capacity, shorten, shortenAt, prompts } = this.#ai, { gitlab } = this.#o.records.settings;
    return JSON.stringify([on, url, model, typing, fill, drafts, wording, remember, examples, forget, capacity, shorten, shortenAt, prompts.match, prompts.issue, prompts.text, gitlab.on, gitlab.url, gitlab.project, this.#o.records.demo]);
  }
  /** Ayar değişince. Öneriyi etkilemeyen bir ayarsa süren iş bozulmaz. */
  apply() {
    if (this.#sign() !== this.#signature) this.reset();
  }
  /** Bağlantı yeniden kuruldu ya da öneriyi etkileyen bir ayar değişti: eskisinden kalan bekleme ve yanıt geçersizdir. */
  reset() {
    this.clear();
    this.#signature = this.#sign();
    this.#queue.reset();
  }
  /** Bekleyen incelemeleri ve bellekteki önerileri bırakır. Sunucunun bekleme süresi, tercihler, geçmiş ve kayıtlar durur. */
  clear() {
    this.#epoch++;
    for (const form of [...this.#forms.keys()]) this.cancel(form, true);
    this.#queue.clear();
    this.#given.clear();
  }
}

const digest = (...parts: string[]) => createHash('sha256').update(parts.join('\n\0')).digest('hex');
/** Yerelde bakılan işlerin sayısı: günlükte hepsi, yeni görevde yalnız açık olanlar. */
const scannedIn = ({ issues }: FullPool, place: AiPlace) => (place === 'quick' ? issues.filter((i) => !i.done) : issues).length;
/** Kullanıcının sona koyduğu nokta düzeltmede de kalır. */
const withEnd = (before: string, after: string) => { const end = /[.!?…]+$/.exec(before)?.[0] ?? ''; return end && !/[.!?…]$/.test(after) ? after + end : after; };
