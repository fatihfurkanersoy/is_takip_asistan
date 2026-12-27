// Chat’in arka plan çözümlemesi: hangi konu ne zaman modele sorulur? Değişmeyen konuşma yeniden gönderilmez, yazışma sürerken kısa süre beklenir.
// Sorular ortak kuyruğun en sonundadır. Hata “iş yok” demek değildir, kuralların bulduğu görünmeye devam eder.
import { parseAnswer } from '../core/brief.ts';
import { checkQuestion, mergeTopic, partOf, settleTopic, topicQuestion, type AskedTopic, type ChatQuestion, type Merged } from '../core/chat/ai.ts';
import { CHAT } from '../core/chat/limits.ts';
import { isPut } from '../core/chat/view.ts';
import { promptVersion, type PromptId } from '../core/ai-prompts.ts';
import { guessTokens } from '../core/assist.ts';
import { instant } from '../core/dates.ts';
import type { AiSettings } from '../core/settings.ts';
import { longAnswer } from './ai-client.ts';
import { newSeat, PROBLEMS, type Outcome, type Seat, type Spec } from './assist-queue.ts';
import type { ChatArchive, TopicRow } from './chat-archive.ts';
import type { ChatTopics } from './chat-topics.ts';
import type { Clock } from './clock.ts';

export interface BrainView {
  /** Sırada bekleyen konu ve şu an sorulan. */
  waiting: number; busy: boolean; problem: string | null;
}
export interface BrainOptions {
  archive: ChatArchive; topics: ChatTopics; clock: Clock; me: string;
  /** Analiz açık mı ve özel mesajlar modele gidebilir mi? */
  allowed: () => { on: boolean; dms: boolean };
  ai: () => AiSettings; capacity: () => number | null;
  /** Kanalın görünen adı, amacı ve var olan başlıklar. */
  about: (room: string) => Pick<AskedTopic, 'place' | 'purpose' | 'heads'>;
  ask: (spec: Spec, seat: Seat) => Promise<Outcome | null>;
  onView: () => void;
  log?: (where: string, error: unknown) => void;
}
const TRIES = 2;

export class ChatBrain {
  #o: BrainOptions;
  #work: Promise<void> | null = null;
  #wake: (() => void) | null = null;
  #over = false;
  #problem: string | null = null;
  /** Konu → bu değişikliğin ilk ve son görüldüğü an. */
  #moved = new Map<string, { first: number; last: number }>();
  #broken = new Map<string, number>();
  /** Doğrulanmayı bekleyen birinci yanıtlar. İkinci istek kesilirse birincisi yinelenmez. */
  #half = new Map<string, Merged>();
  /** Süren soru ve konusu. İzin kalkınca yarıda kesilir. */
  #asking: { topic: TopicRow; seat: Seat } | null = null;

  constructor(options: BrainOptions) {
    this.#o = options;
  }
  get view(): BrainView {
    return { waiting: this.#open.length, busy: this.#work !== null, problem: this.#problem };
  }
  stop() {
    this.#over = true;
    this.#wake?.();
  }
  /** İzin ya da sunucu değişti. Artık gidemeyecek konunun süren isteği kesilir. */
  recheck() {
    if (this.#asking && !this.#may(this.#asking.topic)) this.#asking.seat.leave(true);
    this.nudge();
  }
  #may(t: Pick<TopicRow, 'tags'>) {
    const { on, dms } = this.#o.allowed();
    return on && (dms || !t.tags.dm);
  }
  get done() {
    return this.#work ?? Promise.resolve();
  }
  /** Konular değişti. İlk okumadan gelen eski mesajlar için beklenmez. */
  moved(rows: readonly TopicRow[]) {
    const now = this.#o.clock.now();
    for (const t of rows) if (now - t.last < CHAT.hurry) { const k = `${t.room}/${t.id}`, was = this.#moved.get(k); this.#moved.set(k, { first: was?.first ?? now, last: now }); }
    this.nudge();
  }
  nudge() {
    if (this.#over || this.#work) return;
    this.#wake?.();
    this.#wake = null;
    const next = this.#next();
    if (!next) return;
    const wait = next.at - this.#o.clock.now();
    if (wait > 0) {
      this.#wake = this.#o.clock.after(wait, () => { this.#wake = null; this.nudge(); });
      return;
    }
    this.#work = this.#think(next.topic).catch((error) => { this.#o.log?.('sohbet çözümleme', error); return false; }).then((more) => {
      this.#work = null;
      if (this.#over) return;
      this.#o.onView();
      if (more) this.nudge();
    });
  }
  #mark(version: string) {
    const ai = this.#o.ai();
    return `${version}|${promptVersion(ai, ['chat', 'chatCheck'])}|${ai.model}`;
  }
  get #open(): TopicRow[] {
    const { archive } = this.#o;
    if (!this.#o.allowed().on) return [];
    return [...archive.live.values()].filter((t) => t.asked !== this.#mark(t.version) && this.#may(t) && archive.rooms.get(t.room)?.sync.state === 'ok' && !isPut(t, t.choice));
  }
  /** Özel mesajlar, doğrudan etiketler ve yaklaşan toplantılar geçmiş taramasının önüne geçer. */
  #next(): { topic: TopicRow; at: number } | null {
    const now = this.#o.clock.now();
    const soon = (t: TopicRow) => t.actions.some((a) => a.id === 'meeting-1' && a.when && instant(a.when.day, a.when.start ?? 0) - now < CHAT.soon && instant(a.when.day, a.when.start ?? 1440) > now);
    const rank = (t: TopicRow) => (soon(t) ? 0 : t.tags.dm || t.tags.me ? 1 : t.mine ? 2 : 3);
    const ready = (t: TopicRow) => { const m = this.#moved.get(`${t.room}/${t.id}`); return m ? Math.min(m.last + CHAT.settle, m.first + CHAT.hurry) : 0; };
    const all = this.#open.map((topic) => ({ topic, at: ready(topic) })), due = all.filter((x) => x.at <= now).sort((a, b) => rank(a.topic) - rank(b.topic) || b.topic.last - a.topic.last);
    return due[0] ?? all.sort((a, b) => a.at - b.at)[0] ?? null;
  }
  /** Tek konu, bir ya da iki istek. Yanıt alınamadıysa false döner, bir sonraki dakikada yeniden bakılır. */
  async #think(t: TopicRow): Promise<boolean> {
    const { archive, topics, clock, me, ai } = this.#o, all = archive.topicPosts(t.room, t.id), mark = this.#mark(t.version), id = `${t.room}/${t.id}/${mark}`;
    this.#o.onView();
    if (!all.length || all.every((p) => p.locked)) return topics.settle(t.room, t.id, t.version, null, mark);
    const x: AskedTopic = { me, kind: archive.rooms.get(t.room)!.room.kind, now: clock.now(), names: topics.names, ...this.#o.about(t.room) };
    let posts = all, question = topicQuestion(all, x, ai());
    for (const most of [7000, 3500, 1500, 700]) {
      posts = partOf(all, t, most);
      question = topicQuestion(posts, x, ai());
      if (this.#fits(question)) break;
    }
    // Modelin sınırına en kısa hâliyle de sığmayan konuda kuralların bulduğu kalır.
    if (!this.#fits(question)) return topics.settle(t.room, t.id, t.version, null, mark);
    let merged = this.#half.get(id) ?? null;
    if (!merged) {
      const out = await this.#send(t, question, 'chat', `${id}/1`, (raw) => mergeTopic(parseAnswer(raw), posts, t, x) !== null);
      if (this.#over) return false;
      if (out === 'broken') return topics.settle(t.room, t.id, t.version, null, mark);
      if (out === null) return false;
      merged = mergeTopic(parseAnswer(out), posts, t, x)!;
    }
    let verdict: unknown = null;
    if (merged.claims.length) {
      this.#half.set(id, merged);
      const check = checkQuestion(posts, merged.claims, x, ai()), out = this.#fits(check) ? await this.#send(t, check, 'chatCheck', `${id}/2`, (raw) => Array.isArray((parseAnswer(raw) as { sonuc?: unknown } | null)?.sonuc)) : 'broken';
      if (this.#over) return false;
      if (out === null) return false;
      verdict = out === 'broken' ? null : parseAnswer(out);
    }
    this.#half.delete(id);
    // Bu arada yeni mesaj geldiyse yanıt atılır, konu yeni hâliyle sırasını bekler.
    topics.settle(t.room, t.id, t.version, settleTopic(merged, verdict, posts), mark);
    this.#moved.delete(`${t.room}/${t.id}`);
    this.#problem = null;
    return true;
  }
  #fits(q: ChatQuestion) {
    return longAnswer(this.#o.capacity(), guessTokens(q.system + q.user)) !== null;
  }
  /** Ham yanıt. `broken` modelin iki kez okunamayan yanıt verdiğini, null daha sonra sorulacağını söyler. */
  async #send(t: TopicRow, q: ChatQuestion, job: PromptId, key: string, check: (raw: string) => boolean): Promise<string | 'broken' | null> {
    const tokens = guessTokens(q.system + q.user), { ai } = this.#o, seat = newSeat();
    if (!this.#may(t)) return null;
    this.#asking = { topic: t, seat };
    const out = await this.#o.ask({
      key, prompt: q, tokens, most: longAnswer(this.#o.capacity(), tokens) ?? undefined, check, allowed: () => this.#may(t),
      row: { job: () => ({ job, end: 'ready', iid: null }), place: 'chat', parts: [job], prompts: ai(), scanned: 0, sent: 0, labels: 0, prefs: 0, shortened: false },
    }, seat).finally(() => (this.#asking = null));
    if (!out) return null;
    if (out.text !== null) {
      this.#broken.delete(key);
      return out.text;
    }
    this.#problem = out.problem;
    if (out.problem !== PROBLEMS.broken) return null;
    const n = (this.#broken.get(key) ?? 0) + 1;
    this.#broken.set(key, n);
    return n >= TRIES ? 'broken' : null;
  }
}
