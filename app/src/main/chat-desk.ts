// Chat’in ana süreçteki yüzü: hesabın arşivini açar, eşitlemeyi, konuları ve çözümlemeyi yürütür, ekrana özet verir.
// Hesap değişince, bağlantı kesilince, örnek verilere geçince ve yedeğe dönünce süren her iş bırakılır; geç gelen yanıt yeni hesaba yazılmaz.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { mergeAsk, pastRange, readAsk, type Asked, type AskWorld } from '../core/chat/ask.ts';
import { findQuestion, mergeTopic, readFind, settleTopic } from '../core/chat/ai.ts';
import { emptyBox, noSync, type ChatAnswer, type ChatArchiveView, type ChatBox, type ChatFound, type ChatMind, type ChatNews, type ChatPhase, type ChatRoom, type ChatSource, type ChatSpan, type ChatSyncView, type Held } from '../core/chat/box.ts';
import { demoChat, DEMO_PHOTO } from '../core/chat/demo.ts';
import { codesOf } from '../core/chat/group.ts';
import { freshHeads, headBook, newHead, projectHead, type HeadBook, type Placed } from '../core/chat/heads.ts';
import { CHAT } from '../core/chat/limits.ts';
import { isImage, row } from '../core/chat/message.ts';
import { consentOf, isHush, readPrefs } from '../core/chat/prefs.ts';
import { readTopic } from '../core/chat/read.ts';
import type { SearchContext } from '../core/chat/search.ts';
import type { ChatPrefs, ChatQuery, Head, Post, Topic, TopicChoice } from '../core/chat/types.ts';
import { isLoved, itemsOf, linkState, newsFrom, topicKey, type ChatItem } from '../core/chat/view.ts';
import { parseAnswer } from '../core/brief.ts';
import { Refusal, type Command } from '../core/commands.ts';
import { dayAt, instant, minutesAt, type Day } from '../core/dates.ts';
import { readBy } from '../core/rocket.ts';
import { guessTokens } from '../core/assist.ts';
import type { Change } from '../core/model.ts';
import type { AiSettings } from '../core/settings.ts';
import { longAnswer } from './ai-client.ts';
import type { Outcome, Seat, Spec } from './assist-queue.ts';
import type { Bell } from './bell.ts';
import { accountOf, archiveFile, archiveKey, ChatArchive, LOST_KEY, newSync, type Start, type TopicRow } from './chat-archive.ts';
import { ChatBrain } from './chat-brain.ts';
import { ChatSearch, PastSearch } from './chat-search.ts';
import { ChatSync, type Seen } from './chat-sync.ts';
import { ChatTopics, RULES } from './chat-topics.ts';
import type { Clock } from './clock.ts';
import type { Vault } from './outside.ts';
import type { Records } from './records.ts';
import { RocketError, type Access, type RocketClient } from './rocket-client.ts';

export interface DeskOptions {
  records: Records; clock: Clock; client: RocketClient; vault: Vault; folder: string;
  access: () => Promise<Access | null>; refuse: () => void;
  ai: () => AiSettings; usable: () => boolean; capacity: () => number | null;
  ask: (spec: Spec, lane: true | 'idle', seat?: Seat) => Promise<Outcome | null>;
  isShown: () => boolean; bell: Bell; open: (url: string) => unknown;
  /** Örnekteki fotoğraf. */
  photo: () => Uint8Array;
  /** Ekrana girişte iki kontrol arasındaki en kısa süre. */
  enter?: number | undefined;
  onNews: (news: ChatNews) => void; log?: (where: string, error: unknown) => void;
}
interface Session {
  account: string; archive: ChatArchive; prefs: ChatPrefs; book: HeadBook; topics: ChatTopics; search: ChatSearch;
  sync: ChatSync | null; brain: ChatBrain | null; past: PastSearch | null; demoNow: number | null;
}
/** Zilde daha önce sayılan işler: bağ kimliği → son hâli. */
type Told = Record<string, string>;
const SHOT_LIMIT = 6, ASK_WAIT = 3000, NOT_OPEN = 'Chat takibi açık değil.', MOVED = 'Bu konuşma az önce değişti. Son hâline bakıp yeniden dene.';

export class ChatDesk {
  #o: DeskOptions;
  #own: Session | null = null;
  #demo: Session | null = null;
  #phase: ChatPhase = 'off';
  #problem: string | null = null;
  #opening: Promise<void> | null = null;
  /** Hesap, örnek mod ya da yedek değişince artar. Eski yanıt bununla tanınır. */
  #epoch = 0;
  #rev = 0;
  #tab = false;
  #day: Day | null = null;
  /** Pencere ne zamandır gizli? */
  #hidden: number | null = null;
  #photos = new Map<string, Promise<string>>();
  #news: (() => void) | null = null;

  constructor(options: DeskOptions) {
    this.#o = options;
    const { records } = options;
    records.own.onChange((changes) => this.#projects(changes));
    records.onRestore(() => {
      this.#photos.clear();
      this.#own?.past?.stop();
      // Yedekteki bekleme eskidir, sunucunun şimdi beklettiği süre korunur. Kayda dönüş bittikten sonra yazılır.
      setImmediate(() => {
        this.#o.client.queue.keep();
        this.account();
      });
    });
  }
  get #session(): Session | null {
    return this.#o.records.demo ? (this.#demo ??= this.#openDemo()) : this.#own;
  }
  #need(): Session {
    const s = this.#session;
    if (!s) throw new Refusal(NOT_OPEN);
    return s;
  }

  // Yaşam döngüsü

  /** Bağlantı kuruldu, kesildi ya da başka hesaba geçildi. Arşiv silinmez, yalnız kapanır. */
  account() {
    this.#epoch++;
    this.#close(this.#own);
    this.#own = null;
    this.#phase = 'off';
    this.#problem = null;
    this.#photos.clear();
    this.#bump();
    void this.#open();
  }
  /** Örnek verilere girildi ya da çıkıldı. */
  demo() {
    this.#close(this.#demo);
    this.#demo = null;
    this.#photos.clear();
    this.#own?.past?.stop();
    this.#bump();
  }
  stop() {
    this.#epoch++;
    this.#news?.();
    this.#close(this.#own);
    this.#close(this.#demo);
    this.#own = this.#demo = null;
  }
  #close(s: Session | null) {
    s?.past?.stop();
    s?.brain?.stop();
    s?.sync?.stop();
    s?.archive.close();
  }
  /** Bağlı hesabın arşivi varsa açar. Yoksa takip kullanıcı başlatana kadar başlamaz. */
  #open(): Promise<void> {
    return (this.#opening ??= this.#load().catch((error) => {
      if (!(error instanceof Refusal)) this.#o.log?.('sohbet arşivi', error);
      this.#phase = error instanceof Refusal && error.message === LOST_KEY ? 'lost' : 'ready';
      this.#problem = error instanceof Refusal ? error.message : 'Mesaj arşivi açılamadı.';
      this.#bump();
    }).finally(() => (this.#opening = null)));
  }
  async #load() {
    const epoch = this.#epoch, access = await this.#o.access();
    if (epoch !== this.#epoch || this.#own) return;
    if (!access) {
      this.#phase = 'off';
      return;
    }
    const account = accountOf(access.url, access.user), file = archiveFile(this.#o.folder, account);
    if (!fs.existsSync(file)) {
      this.#phase = 'ready';
      return this.#bump();
    }
    const archive = ChatArchive.open(file, await archiveKey(this.#o.vault, false));
    if (epoch !== this.#epoch) return archive.close();
    if (!archive.start) {
      // Başlangıcı yazılmadan kapanmış arşiv boştur.
      archive.close();
      ChatArchive.remove(file);
      this.#phase = 'ready';
      return this.#bump();
    }
    this.#own = this.#begin(account, archive, access);
    this.#phase = 'on';
    this.#problem = null;
    this.#bump();
    this.#own.sync!.tick();
    this.#own.brain!.nudge();
  }
  /** “Chat takibini başlat”. İlk okumanın sınırı bu an ve sunucunun saatiyle bir kez yazılır, sonra değişmez. */
  async start(fresh: boolean, first: Partial<ChatPrefs> = {}): Promise<void> {
    if (this.#o.records.demo) throw new Refusal('Örnek verilerde takip başlatılmaz.');
    await this.#opening;
    if (this.#own) return;
    const epoch = this.#epoch, access = await this.#o.access();
    if (!access) throw new Refusal('Önce Rocket.Chat’e bağlan.');
    const me = row(await this.#o.client.get(access, 'me')), at = this.#o.client.serverNow(access.url);
    if (me._id !== access.user) throw new Refusal('Rocket.Chat başka bir hesapla yanıt verdi. Yeniden bağlan.');
    const account = accountOf(access.url, access.user), file = archiveFile(this.#o.folder, account);
    if (fs.existsSync(file) && this.#phase === 'lost') {
      if (!fresh) throw new Refusal(LOST_KEY);
      ChatArchive.remove(file);
    }
    const key = await archiveKey(this.#o.vault, true);
    if (epoch !== this.#epoch) throw new Refusal('Bu arada bağlantı değişti.');
    const archive = ChatArchive.open(file, key), start: Start = { at, floor: at - CHAT.first, url: access.url, user: access.user, name: String(me.name ?? ''), username: String(me.username ?? '') };
    archive.setMeta('start', start);
    // Özel mesaj ve yapay zekâ seçimi ilk istekten önce geçerlidir.
    archive.setMeta('prefs', readPrefs(first));
    archive.savePerson({ id: start.user, name: start.name || start.username, username: start.username });
    this.#own = this.#begin(account, archive, access);
    this.#phase = 'on';
    this.#problem = null;
    this.#bump();
    this.#own.sync!.enter(true);
  }
  #begin(account: string, archive: ChatArchive, access: Access): Session {
    const { clock, client, records, log } = this.#o, me = archive.start!.user, s = this.#session0(account, archive, null);
    s.brain = new ChatBrain({
      archive, topics: s.topics, clock, me, ai: this.#o.ai, capacity: this.#o.capacity, ask: (spec, seat) => this.#o.ask(spec, 'idle', seat), log, onView: () => this.#bump(false),
      allowed: () => ({ on: this.#thinks(s) && !records.demo, dms: s.prefs.dms && s.prefs.aiDms }),
      about: (room) => { const { alias, purpose } = s.prefs.rooms[room] ?? {}; return { place: alias ?? archive.rooms.get(room)?.room.name ?? '', purpose: purpose ?? null, heads: s.book.list.filter((h) => h.id !== 'other').map((h) => h.name) }; },
    });
    s.sync = new ChatSync({
      client, clock, archive, log, access: async () => { const now = await this.#o.access(); return now && now.url === access.url && now.user === access.user ? now : null; },
      pace: () => s.prefs.pace, dms: () => s.prefs.dms, seen: () => this.#seen, watched: () => this.#watched(s),
      onPosts: (room, changed, gone) => s.topics.onPosts(room, changed, gone), onRoom: (room) => { s.topics.onRoom(room); this.#bump(); },
      onView: () => { this.#tell(s); this.#bump(false); }, onRefused: this.#o.refuse, enter: this.#o.enter,
    });
    // Eski sürümün yanlış okuduğu konu, yazışma ilerleyene kadar öyle kalırdı. Sunucuya ve modele istek gitmez.
    if (archive.meta('rules') !== RULES) {
      s.topics.reread();
      archive.setMeta('rules', RULES);
    }
    return s;
  }
  /** Eşitlemesi olmayan parçalar: örnek veride de aynıdır. */
  #session0(account: string, archive: ChatArchive, demoNow: number | null): Session {
    const { clock, records } = this.#o, me = archive.start!.user, now = () => demoNow ?? clock.now(), store = () => (demoNow === null ? records.own : records.store);
    const s = { account, archive, prefs: readPrefs(archive.meta('prefs')), sync: null, brain: null, past: null, demoNow } as unknown as Session;
    const book = () => headBook({ projects: Object.values(store().state.projects).sort((a, b) => a.pos - b.pos), prefs: s.prefs, found: archive.heads, room: (id) => archive.rooms.get(id)?.room });
    s.book = book();
    s.topics = new ChatTopics({
      archive, now, me, heads: () => s.book, from: () => this.#from(s),
      onChange: (rows) => {
        const made = freshHeads([...archive.live.values()].map((t) => t.subject), s.book);
        if (made.length) {
          archive.setMeta('heads', [...archive.heads, ...made]);
          s.book = book();
        }
        s.brain?.moved(rows);
        this.#bump();
      },
    });
    const placed = (p: Post, topic: string): Placed => { const t = archive.placed.get(topicKey(p.room, topic || p.id)); return { room: p.room, subject: t?.subject ?? null, choice: t?.choice ?? {} }; };
    const ctx: SearchContext = { me, room: (id) => archive.rooms.get(id)?.room, head: (p, topic) => s.book.place(placed(p, topic)).head, project: (p, topic) => s.book.project(placed(p, topic)).id, kept: (p, topic) => placed(p, topic).choice.state === 'kept' };
    s.search = new ChatSearch({ archive, ctx, now, visible: (room) => this.#visible(s, room), saved: () => readBy(store().state, { url: archive.start!.url, user: me, dms: s.prefs.dms }) });
    return s;
  }
  #openDemo(): Session {
    const today = dayAt(this.#o.clock.now()), d = demoChat(today), archive = ChatArchive.open(null, randomBytes(32));
    archive.setMeta('start', { at: d.now, floor: d.now - CHAT.first, url: 'https://ornek', user: d.me.id, name: d.me.name, username: d.me.username } satisfies Start);
    archive.setMeta('heads', d.heads);
    archive.setMeta('seen', { day: today, before: null });
    for (const p of d.people) archive.savePerson(p);
    const s = this.#session0('ornek', archive, d.now);
    for (const room of d.rooms) {
      archive.saveRoom(room, { ...newSync(d.now - CHAT.first, d.now, d.now, false), scan: null, done: d.now });
      archive.save({ room: room.id, reads: d.posts.filter((p) => p.room === room.id).map((post) => ({ post, person: null })), span: { room: room.id, from: d.now - CHAT.first, to: d.now } });
      s.topics.onRoom(room.id);
    }
    // Hazır yanıtlar da gerçek modelinki gibi birleştirilir ve denetlenir.
    for (const t of [...archive.live.values()]) {
      const { kind, name } = archive.rooms.get(t.room)!.room, said = d.answers[topicKey(t.room, t.id)], posts = archive.topicPosts(t.room, t.id), x = { me: d.me.id, kind, now: d.now, names: s.topics.names, place: name, purpose: null, heads: [] };
      const merged = said && mergeTopic(said.first, posts, readTopic(posts, { ...x, subject: s.book.subject }), x);
      if (merged) s.topics.settle(t.room, t.id, t.version, settleTopic(merged, said.second, posts), t.version);
    }
    return s;
  }

  // Zaman ve haber

  get #seen(): Seen {
    return !this.#o.isShown() ? 2 : this.#tab ? 0 : 1;
  }
  /** Her dakika ve uykudan dönünce. */
  tick() {
    const s = this.#own;
    s?.brain?.recheck();
    if (this.#phase === 'off' && !this.#own) void this.#open();
    if (!s) return;
    const today = dayAt(this.#o.clock.now());
    if (this.#day !== today) {
      this.#day = today;
      s.topics.sweep();
      this.#bump();
    }
    // Tepside beklerken bütün arşiv bellekte durmaz.
    this.#hidden = this.#seen === 2 ? (this.#hidden ?? this.#o.clock.now()) : null;
    if (this.#hidden !== null && this.#o.clock.now() - this.#hidden >= CHAT.unload) s.archive.rest();
    s.sync?.tick();
    this.#tell(s);
  }
  /** Chat ekranı açıldı ya da kapandı. Açılınca son kontrol bir dakikadan eskiyse bakılır. */
  seen(on: boolean) {
    this.#tab = on;
    const s = this.#own;
    if (!on || !s || this.#o.records.demo) return;
    const today = dayAt(this.#o.clock.now()), was = s.archive.meta<{ day: Day; before: Day | null }>('seen');
    if (was?.day !== today) s.archive.setMeta('seen', { day: today, before: was?.day ?? null });
    s.sync!.enter();
    this.#tell(s);
  }
  refresh(): Held {
    return this.#own?.sync?.enter(true) ?? null;
  }
  #from(s: Session): Day {
    const now = s.demoNow ?? this.#o.clock.now(), seen = s.archive.meta<{ day: Day; before: Day | null }>('seen');
    return newsFrom(dayAt(now), seen && seen.day !== dayAt(now) ? seen.day : (seen?.before ?? null), dayAt(s.archive.start!.floor));
  }
  /** `content`: özet ya da arama değişti. Üst üste gelen haberler tek seferde gider. */
  #bump(content = true) {
    if (content) this.#rev++;
    if (this.#news) return;
    this.#news = this.#o.clock.after(60, () => {
      this.#news = null;
      this.#o.onNews(this.#live());
    });
  }
  #live(): ChatNews {
    const s = this.#session;
    return { rev: this.#rev, sync: s ? this.#syncOf(s) : noSync, mind: this.#mind(s), past: s?.past?.view ?? null };
  }
  #syncOf(s: Session): ChatSyncView {
    if (!s.sync) return { ...noSync, at: s.demoNow, ready: s.archive.rooms.size, total: s.archive.rooms.size };
    const view = s.sync.view, long = [...s.archive.rooms.values()].some((r) => r.sync.done !== null && r.sync.scan && r.sync.state === 'ok');
    return { ...view, behind: long };
  }
  #mind(s: Session | null): ChatMind {
    return !s || s.demoNow !== null ? { state: 'on', waiting: 0, busy: false, problem: null } : { state: this.#o.usable() ? consentOf(s.prefs, this.#o.ai().url) : 'none', ...s.brain!.view };
  }
  /** Bu sunucuya izin verildi mi? Ekranda sorulmamış ya da başka sunucu için verilmiş izin geçmez. */
  #thinks(s: Session) {
    return this.#o.usable() && consentOf(s.prefs, this.#o.ai().url) === 'on';
  }

  // Özet

  #visible(s: Session, room: string) {
    const r = s.archive.rooms.get(room);
    return !!r && r.sync.state === 'ok' && (r.room.kind !== 'dm' || s.prefs.dms);
  }
  #items(s: Session, rows: Iterable<TopicRow>): ChatItem[] {
    const now = s.demoNow ?? this.#o.clock.now(), from = this.#from(s), place = (t: Placed) => s.book.place(t).head;
    const loved = (t: Topic) => (s.prefs.people.length || s.prefs.words.length ? isLoved(s.prefs, s.archive.topicPosts(t.room, t.id).map((p) => p.from), s.archive.topicPosts(t.room, t.id).map((p) => p.text).join('\n')) : false);
    const photo = (t: Topic) => s.prefs.photos && s.archive.topicPosts(t.room, t.id).some((p) => p.files.some(isImage));
    return [...rows].filter((t) => this.#visible(s, t.room)).flatMap((t) => itemsOf(t, { now, from, prefs: s.prefs, account: s.account, head: place, project: (x) => s.book.project(x).id, loved, photo }));
  }
  #watched(s: Session): Set<string> {
    const now = this.#o.clock.now(), soon = (day: Day, start: number | null) => { const at = instant(day, start ?? 0); return at > now - 3_600_000 && at - now < CHAT.soon; };
    return new Set([...s.archive.live.values()].filter((t) => t.actions.some((a) => a.id === 'meeting-1' && a.when && soon(a.when.day, a.when.start))).map((t) => t.room));
  }
  async box(): Promise<ChatBox> {
    if (!this.#o.records.demo) await this.#opening;
    const s = this.#session, { demo } = this.#o.records, now = s?.demoNow ?? this.#o.clock.now(), live = this.#live();
    const base = { ...live, demo, now, me: null, account: s?.account ?? '', since: dayAt(now), posts: 0, prefs: s?.prefs ?? readPrefs(null), start: null, phase: demo ? ('on' as const) : this.#phase, problem: this.#problem };
    if (!s) return { ...base, ...emptyBox };
    const { archive } = s, { user, at, floor } = archive.start!, since = this.#from(s), shown = [...archive.live.values()].filter((t) => this.#visible(s, t.room));
    return {
      ...base, me: archive.people.get(user) ?? null, since, posts: [...archive.rooms.keys()].filter((r) => this.#visible(s, r)).reduce((n, r) => n + archive.countFrom(r, instant(since)), 0),
      items: this.#items(s, shown), places: shown.map((t) => ({ key: topicKey(t.room, t.id), room: t.room, subject: t.subject, choice: t.choice })),
      found: archive.heads, start: { at, floor }, people: [...archive.people.values()], rooms: [...archive.rooms.values()].filter((r) => r.sync.state !== 'left' && (r.room.kind !== 'dm' || s.prefs.dms)).map((r) => this.#room(s, r.room.id)),
    };
  }
  #room(s: Session, id: string): ChatRoom {
    const { room, sync } = s.archive.rooms.get(id)!, topics = [...s.archive.live.values()].filter((t) => t.room === id).map((t) => s.book.auto(t));
    return { ...room, alias: s.prefs.rooms[id]?.alias ?? null, auto: topics.find((x, _, all) => all.every((y) => y.head === x.head)) ?? (topics.length ? null : s.book.auto({ room: id, subject: null, choice: {} })), problem: sync.state === 'denied' || sync.problem ? sync.problem : null };
  }
  source(room: string, topic: string): ChatSource {
    const s = this.#need(), { archive } = s, row = archive.topic(room, topic);
    if (!this.#visible(s, room)) throw new Refusal('Bu konuşma artık görünmüyor.');
    const posts = archive.topicPosts(room, topic), spot = row ?? { room, subject: null, choice: {} }, place = s.book.place(spot);
    return {
      room: this.#room(s, room), topic, posts, related: this.#related(s, room, topic, posts), head: place.head, why: place.why, auto: s.book.auto(spot), project: s.book.project(spot).id, choice: row?.choice ?? {}, version: row?.version ?? '',
      items: row ? this.#items(s, [row]) : [], problem: posts.length ? null : 'Bu mesaj silinmiş ya da artık erişilemiyor.',
    };
  }
  /** Aynı iş numarası, araç ya da sinyal başka konuşmada da geçiyorsa yalnız yeri gösterilir, konular birleştirilmez. */
  #related(s: Session, room: string, topic: string, posts: readonly Post[]): ChatSource['related'] {
    const codes = new Set(posts.flatMap((p) => [...codesOf(p)]));
    if (!codes.size) return [];
    return [...s.archive.live.values()].filter((t) => (t.room !== room || t.id !== topic) && this.#visible(s, t.room)).flatMap((t) => {
      const near = s.archive.topicPosts(t.room, t.id).find((p) => [...codesOf(p)].some((c) => codes.has(c)));
      return near ? [{ key: topicKey(t.room, t.id), room: t.room, topic: t.id, at: near.at, title: t.actions[0]?.title ?? '', from: near.from }] : [];
    }).slice(0, 5);
  }

  // Seçimler

  choose(room: string, topic: string, patch: Partial<TopicChoice> & { drop?: (keyof TopicChoice)[] }) {
    // Özette hiç yer almamış mesaj da takip edilebilir.
    if (!this.#need().topics.choose(room, topic, patch)) throw new Refusal('Bu konuşma bulunamadı.');
  }
  savePrefs(prefs: ChatPrefs) {
    const s = this.#need(), next = readPrefs(prefs), dms = s.prefs.dms, known = new Set([...s.archive.heads.map((h) => h.id), ...Object.values(this.#o.records.store.state.projects).map((p) => projectHead(p.id))]);
    const made: Head[] = [];
    for (const h of next.heads) if (!known.has(h.id)) made.push(newHead(h.id, h.name, 'user', [...s.book.list, ...made]));
    if (made.length) s.archive.setMeta('heads', [...s.archive.heads, ...made]);
    s.archive.setMeta('prefs', next);
    s.prefs = next;
    this.#rebook(s);
    if (!next.dms || !next.photos) this.#photos.clear();
    this.#bump();
    if (!s.sync) return;
    if (next.dms !== dms) s.sync.enter(true);
    s.sync.tick();
    s.brain!.recheck();
  }
  #rebook(s: Session) {
    const { records } = this.#o, { state } = s.demoNow === null ? records.own : records.store;
    s.book = headBook({ projects: Object.values(state.projects).sort((a, b) => a.pos - b.pos), prefs: s.prefs, found: s.archive.heads, room: (id) => s.archive.rooms.get(id)?.room });
  }
  /** Asistan’daki proje eklendi, adı ya da etiketi değişti, silindi. */
  #projects(changes: Change[]) {
    const s = this.#own;
    if (!s) return;
    if (changes.some((c) => c.t === 'projects')) {
      const names = () => JSON.stringify(s.book.list.filter((h) => h.projectId).map((h) => [h.id, h.name])), before = names();
      this.#rebook(s);
      if (names() !== before || changes.some((c) => c.t === 'projects' && JSON.stringify((c.a as { labels?: unknown } | null)?.labels) !== JSON.stringify((c.b as { labels?: unknown } | null)?.labels))) s.topics.reread();
      this.#bump();
    }
  }

  // Arama

  search(q: ChatQuery, page: { offset?: number; limit?: number; latest?: boolean }): Promise<ChatFound> {
    return this.#need().search.find(q, page);
  }
  #world(s: Session): AskWorld {
    return { today: dayAt(s.demoNow ?? this.#o.clock.now()), me: s.archive.start!.user, people: [...s.archive.people.values()], rooms: [...s.archive.rooms.values()].filter((r) => this.#visible(s, r.room.id)).map((r) => ({ ...r.room, alias: s.prefs.rooms[r.room.id]?.alias })) };
  }
  /** “AI ile bul”. Geçmişe ancak kullanıcının bu cümlesi açıkça istiyorsa gidilir. */
  async ask(text: string, before: Asked | null): Promise<ChatAnswer> {
    const s = this.#need(), epoch = this.#epoch, world = this.#world(s);
    let asked = readAsk(text, world, before), by: ChatAnswer['by'] = 'rule', problem: string | null = null;
    const sought = ({ query: { text, any, not, from, notFrom } }: Asked) => JSON.stringify([text, any, not, from, notFrom]), follows = !!before && sought(asked) === sought(before);
    if (!asked.rulesOnly && !follows && s.brain && this.#thinks(s)) {
      const q = findQuestion(text, before?.query.text || null, this.#o.clock.now(), this.#o.ai()), tokens = guessTokens(q.system + q.user), most = longAnswer(this.#o.capacity(), tokens);
      if (most) {
        const row: Spec['row'] = { job: () => ({ job: 'chatFind', end: 'ready', iid: null }), place: 'chat', parts: ['chatFind'], prompts: this.#o.ai(), scanned: 0, sent: 0, labels: 0, prefs: 0, shortened: false };
        let enough = () => {};
        const wait = new Promise<null>((go) => { enough = this.#o.clock.after(ASK_WAIT, () => go(null)); }), out = await Promise.race([this.#o.ask({ key: `find ${this.#rev} ${text}`, prompt: q, tokens, most, check: (raw) => readFind(parseAnswer(raw)) !== null, row }, true), wait]);
        enough();
        const found = out?.text ? readFind(parseAnswer(out.text)) : null;
        if (found) [asked, by] = [mergeAsk(asked, found, text, world), 'model'];
        else problem = out?.problem ?? null;
      }
    }
    if (epoch !== this.#epoch || this.#session !== s) throw new Refusal('Bu arada hesap değişti.');
    asked = await s.search.settle(asked);
    // Yalnız dönem yazıldıysa bu bilgisayarda zaten duran mesajlar yeniden istenmez.
    if (asked.told || (asked.past && s.sync && this.#lacks(s, asked))) this.#scan(s, asked);
    return { asked, by, problem };
  }
  #lacks(s: Session, { query }: Asked) {
    const { from, to } = pastRange(query, dayAt(this.#o.clock.now()), s.prefs.past);
    return s.search.lacks(query, from, to);
  }
  #scan(s: Session, asked: Asked) {
    if (!s.sync) throw new Refusal('Örnek verilerde Rocket.Chat’e bağlanılmaz, eski mesaj taranamaz.');
    s.past?.stop();
    const past: PastSearch = new PastSearch({
      archive: s.archive, search: s.search, topics: s.topics, client: this.#o.client, access: this.#o.access, visible: (room) => this.#visible(s, room), months: () => s.prefs.past, today: () => dayAt(this.#o.clock.now()), log: this.#o.log,
      onView: () => { if (this.#own === s && (!s.past || s.past === past)) this.#bump(); },
    }, asked);
    s.past = past;
    this.#bump();
  }
  stopPast() {
    this.#own?.past?.stop();
  }
  get past() {
    return this.#own?.past?.done ?? Promise.resolve();
  }

  // Fotoğraf ve tarayıcı

  /** Yalnız mesajın kendi eki, yalnız fotoğraf. Yakınlaştırınca yeniden indirilmez, diske yazılmaz. */
  photo(room: string, post: string, file: string): Promise<string> {
    const s = this.#need(), f = s.archive.post(room, post)?.files.find((x) => (x.id ?? x.name) === file), key = `${room}/${post}/${file}`;
    if (!f || !this.#visible(s, room)) throw new Refusal('Bu dosya artık yok.');
    if (!isImage(f)) throw new Refusal('Bu ek fotoğraf değil. Rocket.Chat’te açabilirsin.');
    if (!f.path) throw new Refusal('Fotoğrafın adresi okunamadı. Rocket.Chat’te açabilirsin.');
    const held = this.#photos.get(key);
    if (held) return held;
    const work = this.#load0(s, f.path);
    this.#photos.set(key, work);
    work.catch(() => this.#photos.delete(key));
    while (this.#photos.size > SHOT_LIMIT) this.#photos.delete(this.#photos.keys().next().value!);
    return work;
  }
  async #load0(s: Session, path: string): Promise<string> {
    const url = (type: string, data: Uint8Array) => `data:${type};base64,${Buffer.from(data).toString('base64')}`;
    if (s.demoNow !== null) {
      if (path !== DEMO_PHOTO) throw new Refusal('Örnekte bu fotoğraf yok.');
      return url('image/jpeg', this.#o.photo());
    }
    if (!s.prefs.photos) throw new Refusal('Fotoğraflar kapalı. Özelleştir’den açabilirsin.');
    const access = await this.#o.access();
    if (!access) throw new Refusal('Rocket.Chat’e yeniden bağlan.');
    const { type, data } = await this.#o.client.file(access, path).catch((error) => { throw error instanceof RocketError && error.about === 'message' ? new Refusal('Fotoğraf silinmiş ya da erişimin yok.') : error; }), kind = kindOf(data);
    // Sunucunun giriş sayfası ya da başka bir belge fotoğraf diye gösterilmez.
    if (!kind) throw new Refusal(/^image\//.test(type) ? 'Bu fotoğraf biçimi gösterilemiyor.' : 'Sunucu fotoğraf yerine başka bir yanıt verdi.');
    return url(kind, data);
  }
  openPost(room: string, post: string) {
    const s = this.#need(), r = s.archive.rooms.get(room)?.room;
    if (s.demoNow !== null) throw new Refusal('Bu bir örnek mesaj, Rocket.Chat’te karşılığı yok.');
    if (!r) throw new Refusal('Bu konuşma bulunamadı.');
    this.#o.open(this.#href(s, room, post)!);
  }
  #href(s: Session, room: string, post: string) {
    const r = s.archive.rooms.get(room)?.room;
    return r && `${s.archive.start!.url}/${r.kind === 'dm' ? `direct/${encodeURIComponent(r.id)}` : `${r.kind === 'group' ? 'group' : 'channel'}/${encodeURIComponent(r.name)}`}?msg=${encodeURIComponent(post)}`;
  }

  // Onay

  /** Onay anında kaynağın hâlâ aynı olduğunu denetler. Ekrandaki eski bilgiyle kayıt açılmaz. */
  guard(command: Command) {
    if (command.type !== 'chat.accept' && command.type !== 'chat.bind' && command.type !== 'chat.update' && command.type !== 'chat.keep' && command.type !== 'chat.drop') return;
    const s = this.#need(), [account, room, topic, action] = command.ref.split('/');
    if (account !== s.account || !room || !topic || !action || !this.#visible(s, room)) throw new Refusal('Bu iş başka bir Chat hesabından. Özeti yenileyip yeniden dene.');
    const row = s.archive.topic(room, topic);
    if (row && row.version !== command.version) throw new Refusal(MOVED);
    if (action.startsWith('post-') ? !s.archive.post(room, action.slice(5)) : !row?.actions.some((a) => a.id === action)) throw new Refusal('Bu işin dayandığı mesaj artık yok.');
    if (command.type === 'chat.accept' && command.make.type === 'meeting.add' && !action.startsWith('post-') && row?.actions.find((a) => a.id === action)?.state !== 'sure') throw new Refusal('Bu toplantının saati daha kesinleşmedi.');
    if (command.type === 'chat.drop' && row?.actions.find((a) => a.id === action)?.state !== 'off') throw new Refusal(MOVED);
  }
  /** “Son durumu kontrol et”: yalnız bu konuşma okunur. */
  async check(room: string): Promise<void> {
    const s = this.#need();
    if (!s.sync) return;
    await s.sync.check(room);
  }
  /** Zile yalnız sayılar düşer: ad, kişi ve mesaj metni yazılmaz. İlk okumadaki eski davetler haber olmaz. */
  #tell(s: Session) {
    const { records, clock, bell } = this.#o, view = s.sync?.view;
    if (!view || view.busy || view.ready + view.missing < view.total || !view.total || s !== this.#own) return;
    const told = s.archive.meta<Told>('told'), now = clock.now(), counts = { work: 0, meeting: 0, change: 0 }, next: Told = {}, { state } = records.own;
    for (const i of this.#items(s, s.archive.live.values())) {
      const link = linkState(state, i).state, kind = link === 'changed' || link === 'off' ? 'change' : link !== 'none' || i.quiet ? null : i.kind === 'meeting' && i.when && instant(i.when.day, i.when.start ?? 1439) > now ? 'meeting' : i.kind === 'task' && i.waits && i.mine ? 'work' : null;
      if (!kind) continue;
      const sign = `${kind} ${JSON.stringify([i.when, i.state === 'off'])}`, was = told?.[i.ref];
      next[i.ref] = sign;
      if (told && was !== sign && !(kind === 'work' && was?.startsWith('work')) && (kind !== 'change' || s.prefs.changes) && (kind !== 'meeting' || s.prefs.offers)) counts[kind]++;
    }
    const some = counts.work + counts.meeting + counts.change > 0, looking = this.#seen === 0;
    if (some && !looking && isHush(s.prefs.hush, minutesAt(now))) return;
    if (!told || JSON.stringify(told) !== JSON.stringify(next)) s.archive.setMeta('told', next);
    if (some && !looking) bell.ring({ text: 'Chat’te yenilik var', about: [counts.change && `${counts.change} kayıtta değişiklik`, counts.meeting && `${counts.meeting} toplantı önerisi`, counts.work && `${counts.work} yeni istek`].filter(Boolean).join(' · '), go: 'chat' });
  }

  // Arşiv

  archive(): ChatArchiveView {
    const s = this.#need(), { archive } = s, { at, floor } = archive.start!, { posts, oldest, bytes } = archive.stats, name = (id: string) => s.prefs.rooms[id]?.alias ?? archive.rooms.get(id)?.room.name ?? '';
    const rows = [...archive.rooms.values()].filter((r) => r.sync.state !== 'left' && (r.room.kind !== 'dm' || s.prefs.dms));
    return {
      at, floor, posts, oldest, bytes, checked: s.sync ? s.sync.view.at : s.demoNow, dms: archive.countIn({ from: 0, to: Number.MAX_SAFE_INTEGER, dm: true }),
      behind: rows.filter((r) => r.sync.done === null || r.sync.scan || r.sync.state === 'denied' || r.sync.problem).map((r) => ({ room: r.room.id, name: r.room.name, problem: r.sync.problem })),
      older: rows.flatMap((r) => archive.spans(r.room.id).filter((x) => x.from < floor - 60_000).map((x) => ({ name: name(r.room.id), since: dayAt(x.from), until: dayAt(Math.min(x.to, floor)) }))).slice(0, 40),
      cleared: archive.cleared.map((c) => ({ since: dayAt(Math.max(c.from, 0)), until: dayAt(Math.min(c.to, this.#o.clock.now())), dm: c.dm })),
    };
  }
  #range({ since, until, dm }: ChatSpan) {
    // Bugüne kadar temizlenince, birazdan yazılacak mesajlar etkilenmez.
    return { from: since ? instant(since) : 0, to: Math.min(until ? instant(until, 1440) - 1 : Infinity, this.#o.client.serverNow(this.#need().archive.start!.url)), dm };
  }
  count(span: ChatSpan): number {
    return this.#need().archive.countIn(this.#range(span));
  }
  clear(span: ChatSpan) {
    const s = this.#need(), range = this.#range(span), cut = [...s.archive.rooms.keys()].flatMap((room) => s.archive.topicsIn(room, range).map((topic) => ({ room, topic })));
    if (range.to < range.from) throw new Refusal('Geçerli bir dönem seç.');
    s.past?.stop();
    s.archive.clear(range);
    // Yalnız bir bölümü silinen konuşma, kalan mesajlarıyla yeniden okunur.
    s.topics.renew(cut.map(({ room, topic }) => ({ room, id: topic })));
    this.#photos.clear();
    this.#bump();
  }
  /** Hesabın arşivini tümüyle siler ve takibi durdurur. Kullanıcının onayladığı görev, not ve toplantılar kalır. */
  forget() {
    const s = this.#need();
    if (s.demoNow !== null) throw new Refusal('Örnek verilerin arşivi silinmez.');
    const { file } = s.archive;
    this.#epoch++;
    this.#close(s);
    this.#own = null;
    this.#photos.clear();
    if (file) ChatArchive.remove(file);
    this.#phase = 'ready';
    this.#bump();
  }
}
/** Dosyanın gerçekten fotoğraf olup olmadığı ilk baytlarından anlaşılır. */
function kindOf(data: Uint8Array): string | null {
  const b = Buffer.from(data.buffer, data.byteOffset, Math.min(16, data.byteLength)), hex = b.toString('hex'), text = b.toString('latin1');
  return hex.startsWith('89504e470d0a1a0a') ? 'image/png' : hex.startsWith('ffd8ff') ? 'image/jpeg' : /^GIF8[79]a/.test(text) ? 'image/gif' : text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP' ? 'image/webp' : text.startsWith('BM') ? 'image/bmp' : null;
}
