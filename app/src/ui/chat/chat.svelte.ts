// Chat ekranının durumu. Özet ana süreçten gelir, burada yalnız dizilir. Mesaj metni ancak açılan konuşmada ve arama sonuçlarında bu pencereye gelir.
import { tick } from 'svelte';
import { rangeText, type Asked } from '../../core/chat/ask.ts';
import { RESTS, type ChatBox, type ChatFound, type ChatHit, type ChatNews } from '../../core/chat/box.ts';
import { DEMO_OPEN } from '../../core/chat/demo.ts';
import { headBook, OTHER, type HeadBook } from '../../core/chat/heads.ts';
import { roomLabel } from '../../core/chat/message.ts';
import { describe, isEmpty, without, type Part } from '../../core/chat/search.ts';
import { takePost, type Takeable } from '../../core/chat/take.ts';
import { noQuery, type ActionKind, type ChatPrefs, type ChatQuery, type Post, type Quick, type SavedSearch, type TopicChoice } from '../../core/chat/types.ts';
import { arrange, linkId, topicKey, type ChatItem } from '../../core/chat/view.ts';
import { dayAt, fmtFar } from '../../core/dates.ts';
import { byPos, type Id } from '../../core/model.ts';
import { a, attempt, CHAT_START, clockOf, type ChatPlace, type ChatSpot, type TunePage } from '../lib/app.svelte.ts';
import { api } from '../lib/bridge.ts';

export const PAGE = 50;
export const QUICKS: readonly [Quick | null, string, string][] = [[null, 'Tümü', 'Hızlı seçimi kaldır'], ['me', '@ben', 'Beni doğrudan etiketleyenler'], ['all', '@all', 'Herkese yazılanlar'], ['dm', 'Özel', 'Özel mesajlar']];
export const FILES: readonly [string, string][] = [['any', 'Eki olanlar'], ['image', 'Fotoğraf'], ['pdf', 'PDF'], ['xlsx', 'Excel'], ['csv', 'CSV'], ['blf', 'BLF'], ['log', 'Log'], ['zip', 'ZIP'], ['docx', 'Word']];
/** Açık form: kaydın kaynağı ve formun durduğu yer. Aynı anda tek form açıktır. */
export interface Taking { item: Takeable; kind: ActionKind; at: string }

class ChatScreen {
  box = $state.raw<ChatBox | null>(null);
  news = $state.raw<ChatNews | null>(null);
  /** Özet okunamadı. */
  trouble = $state<string | null>(null);
  found = $state.raw<ChatFound | null>(null);
  taking = $state.raw<Taking | null>(null);
  /** “AI ile bul” yanıt bekliyor. */
  asking = $state(false);
  #open = false;
  #busy = false;
  #again = false;
  #turn = 0;
  #timer = 0;
  #scroller: () => Element | null = () => null;

  rev = $derived(this.news?.rev ?? 0);
  sync = $derived(this.news?.sync ?? this.box?.sync ?? null);
  /** Rocket.Chat’e şimdi sorulamıyor: nedeni ve yeniden bakılacak saat. Dakika yukarı yuvarlanır, yazan saat gelince bekleme gerçekten bitmiştir. */
  rest = $derived.by(() => { const r = this.sync?.rest; return r && r.until > a.now ? { why: r.why, text: RESTS[r.why], at: clockOf(r.until + 59_999) } : null; });
  mind = $derived(this.news?.mind ?? this.box?.mind ?? null);
  past = $derived(this.news?.past ?? null);
  prefs = $derived(this.box?.prefs ?? null);
  /** Örnekte saat hep on ikidir. */
  now = $derived(this.box?.demo ? this.box.now : a.now);
  today = $derived(dayAt(this.now));
  rooms = $derived(new Map((this.box?.rooms ?? []).map((r) => [r.id, r])));
  people = $derived(new Map((this.box?.people ?? []).map((p) => [p.id, p])));
  #twins = $derived.by(() => { const n = new Map<string, number>(); for (const p of this.people.values()) n.set(p.name, (n.get(p.name) ?? 0) + 1); return n; });
  book = $derived<HeadBook>(this.bookOf(this.prefs));
  query = $derived(a.chat.query);
  finding = $derived(a.chat.finding);
  layout = $derived(this.box && this.prefs ? arrange(this.box.items, { now: this.now, quick: this.query.quick, heads: this.book.list, prefs: this.prefs, state: a.state }) : null);
  /** Açık soru, ekrandaki sonuçların sorusuysa. Koşullar elle değişince soru geride kalır. */
  asked = $derived(a.chat.asked && a.chat.asked.asked.query === a.chat.query ? a.chat.asked : null);

  constructor() {
    window.asistan.on((event) => {
      if (event.type === 'chat') {
        const moved = event.news.rev !== this.rev;
        this.news = event.news;
        if (moved && this.#open) void this.load();
      } else if (event.type === 'reload') {
        this.box = this.news = this.found = this.taking = null;
        this.trouble = null;
        if (this.#open) void this.load();
      }
    });
  }
  bookOf(prefs: Pick<ChatPrefs, 'heads' | 'rooms'> | null): HeadBook {
    return headBook({ projects: Object.values(a.state.projects).sort(byPos), prefs: prefs ?? { heads: [], rooms: {} }, found: this.box?.found ?? [], room: (id) => this.rooms.get(id) });
  }

  /** Ekran açılınca. Dönen işlev kapanınca çağrılır. */
  enter(scroller: () => Element | null) {
    this.#open = true;
    this.#scroller = scroller;
    void attempt(() => api.seeChat(true));
    const el = scroller(), known = !!this.box, restore = () => void tick().then(() => el?.scrollTo(0, a.chat.finding ? a.chat.findTop : a.chat.top));
    // Ekran kapanırken sayfa boşaldığı için yer o anda okunamaz, kaydıkça tutulur.
    let top = a.chat.finding ? a.chat.findTop : a.chat.top;
    const moved = () => { if (this.#open && !a.chat.tune) top = el!.scrollTop; };
    el?.addEventListener('scroll', moved, { passive: true });
    if (known) restore();
    void this.load().then(() => { if (!known) restore(); });
    return () => {
      this.#open = false;
      el?.removeEventListener('scroll', moved);
      if (!a.chat.tune) this.set(a.chat.finding ? { findTop: top } : { top });
      this.taking = null;
      void api.seeChat(false).catch(() => {});
    };
  }
  /** Özet ve açık arama yeniden istenir. Üst üste gelen haberler tek okumada toplanır. */
  async load(): Promise<void> {
    if (this.#busy) return void (this.#again = true);
    this.#busy = true;
    try {
      do {
        this.#again = false;
        const box = await api.chatBox();
        this.box = box;
        if (!this.news || box.rev >= this.news.rev) this.news = box;
        this.trouble = null;
        if (box.phase === 'on' && a.chat.account !== box.account) {
          const first = box.demo ? box.items.find((i) => i.key === DEMO_OPEN) : null;
          a.chat = { ...CHAT_START, account: box.account, open: a.chat.open?.at === 'link' ? a.chat.open : first ? { at: 'card', id: first.ref } : null };
        }
        if (a.chat.finding && box.phase === 'on') await this.find();
      } while (this.#again);
    } catch (error) {
      this.trouble = (error as Error).message;
    }
    this.#busy = false;
  }
  refresh = () => attempt(async () => {
    const held = await api.readChat(), { rest } = this;
    if (held === 'recent') a.say('Az önce bakıldı, yeni mesaj yok.');
    else if (held === 'rest') a.say(rest ? `${rest.text}. ${rest.at} olunca ${this.prefs?.pace === 'paused' ? 'yeniden dene' : 'kendiliğinden yeniden bakılacak'}.` : 'Rocket.Chat şu an yeni istek almıyor. Birazdan yeniden dene.');
  });

  // Yer

  set(change: Partial<ChatPlace>) {
    a.chat = { ...a.chat, ...change };
  }
  keepTop() {
    const top = this.#scroller()?.scrollTop ?? 0;
    this.set(a.chat.finding ? { findTop: top } : { top });
  }
  isOpen = (at: ChatSpot['at'], id: string) => a.chat.open?.at === at && a.chat.open.id === id;
  /** Aynı anda tek konuşma açıktır, aynı yere yeniden basmak kapatır. */
  toggle(at: ChatSpot['at'], id: string) {
    this.taking = null;
    this.set({ open: this.isOpen(at, id) ? null : { at, id } });
  }
  shut() {
    this.taking = null;
    this.set({ open: null });
  }
  tune(page: TunePage | null) {
    if (page && !a.chat.tune) this.keepTop();
    this.taking = null;
    this.set({ tune: page });
    void tick().then(() => this.#scroller()?.scrollTo(0, page ? 0 : a.chat.finding ? a.chat.findTop : a.chat.top));
  }

  // Arama: yalnız bu bilgisayardaki arşiv. Rocket.Chat’e istek göndermez.

  /** Koşulları değiştirir ve sonuçları gösterir. `wait` yazarken üst üste aramayı önler. */
  seek(change: Partial<ChatQuery>, wait = 0) {
    const query = { ...a.chat.query, ...change };
    if (!a.chat.finding) this.keepTop();
    this.set({ query, finding: true, count: PAGE, ...(!a.chat.finding && { open: null }) });
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => void this.find(), wait);
  }
  quick(quick: Quick | null) {
    if (a.chat.finding) this.seek({ quick });
    else this.set({ query: { ...a.chat.query, quick } });
  }
  async find(): Promise<void> {
    const turn = ++this.#turn, { query, count } = a.chat, latest = !!this.asked?.asked.latest;
    try {
      const found = await api.findChat(query, { limit: count, latest });
      if (turn === this.#turn) this.found = found;
    } catch (error) {
      if (turn === this.#turn) a.say((error as Error).message, { warn: true });
    }
  }
  more() {
    this.set({ count: a.chat.count + PAGE });
    void this.find();
  }
  drop(part: Part) {
    this.seek(without(a.chat.query, part));
  }
  clear() {
    this.set({ asked: null });
    this.seek(noQuery);
  }
  /** Özete, bırakılan yere döner. Hızlı seçim durur, öbür koşullar kalkar. */
  back() {
    clearTimeout(this.#timer);
    this.#turn++;
    this.found = null;
    this.taking = null;
    this.set({ query: { ...noQuery, quick: a.chat.query.quick }, finding: false, asking: false, asked: null, open: null, findTop: 0 });
    void tick().then(() => this.#scroller()?.scrollTo(0, a.chat.top));
  }
  /** “AI ile bul”. Önceki soru, devam cümlesi için birlikte gider. */
  async ask(said: string): Promise<boolean> {
    if (!said.trim() || this.asking) return false;
    this.asking = true;
    try {
      // Elle yapılan aramadan sonra “eski mesajları da tara” denirse ekrandaki koşullar sürer.
      const { query, finding } = a.chat, last = a.chat.asked?.asked ?? { choices: [], past: false, told: false, again: false, latest: false, period: null };
      const { asked, problem } = await api.askChat(said, finding && !isEmpty(query) ? { ...last, query } : null);
      if (!a.chat.finding) this.keepTop();
      this.set({ query: asked.query, finding: true, count: PAGE, open: null, asked: { said, asked, problem } });
      await this.find();
      return true;
    } catch (error) {
      a.say((error as Error).message, { warn: true });
      return false;
    } finally {
      this.asking = false;
    }
  }
  /** Aynı adlı kişilerden seçilen. */
  choosePerson(id: string) {
    const now = a.chat.asked;
    if (!now) return;
    const asked: Asked = { ...now.asked, choices: [], query: { ...now.asked.query, from: [id] } };
    this.set({ query: asked.query, asked: { ...now, asked }, count: PAGE });
    void this.find();
  }
  open(saved: SavedSearch) {
    this.set({ asked: null });
    this.seek({ ...noQuery, ...saved.query });
  }
  keepSearch = () => attempt(async () => {
    const query = a.chat.query, prefs = this.prefs!, name = this.describe(query);
    if (isEmpty(query)) return;
    await api.keepChatPrefs({ ...prefs, saved: [...prefs.saved.filter((x) => JSON.stringify(x.query) !== JSON.stringify(query)), { id: crypto.randomUUID(), name, query }] });
    a.say('Arama kaydedildi. Filtreler’de duruyor.');
  });
  describe = (q: ChatQuery) => describe(q, (kind, id) => (kind === 'person' ? this.nameOf(id) : kind === 'room' ? this.roomOf(id) : kind === 'head' ? this.book.get(id).name : (a.project(id)?.name ?? 'Projesiz')), (d) => fmtFar(d, this.today));

  // Adlar

  /** Aynı adlı iki kişi, kullanıcı adıyla ayrılır. */
  nameOf(id: string) {
    if (id === 'all' || id === 'here') return `@${id}`;
    if (id === this.box?.me?.id) return 'Sen';
    const p = this.people.get(id);
    return !p ? 'Bilinmeyen kişi' : this.#twins.get(p.name)! > 1 ? `${p.name} (${p.username})` : p.name;
  }
  roomOf(id: string) {
    const r = this.rooms.get(id);
    return r ? roomLabel(r, r.alias ?? undefined) : 'Silinmiş konuşma';
  }
  /** Asistan’a aktarırken hangi proje önerilir ve neden? */
  tieOf(room: string, choice: TopicChoice, projectId: Id | null, head: string): { text: string; bound: boolean } {
    const name = a.project(projectId)?.name, rule = this.prefs?.rooms[room]?.project;
    if ((choice.project && choice.project !== 'none') || (rule && rule !== 'none' && !choice.project)) return { text: name ? `Bağlı · ${name}` : 'Yalnızca Chat', bound: !!name };
    return { text: name ? (this.book.get(head).projectId === projectId && head !== OTHER ? 'Asistan projesi' : `Öneri · ${name}`) : 'Yalnızca Chat', bound: false };
  }

  // Seçimler

  itemsIn = (key: string) => this.box?.items.filter((i) => i.key === key) ?? [];
  /** Bulunan mesaj özetteki bir işin dayanağıysa o iş, değilse mesajın kendisi alınır. İkisi ayrı kayıt olmaz. */
  takeable(h: Extract<ChatHit, { kind: 'post' }>): Takeable {
    const own = this.itemsIn(topicKey(h.post.room, h.topic)).find((i) => i.sources.includes(h.post.id) && i.state !== 'off');
    return own ?? this.takePost(h.post, h.topic, h.version, h.project);
  }
  takePost(post: Post, topic: string, version: string, project: Id | null): Takeable {
    const r = this.rooms.get(post.room);
    return takePost(post, r ?? { kind: 'channel', name: '' }, r?.alias ?? null, { ref: linkId(this.box!.account, post.room, topic, `post-${post.id}`), version, project });
  }
  take(item: Takeable, kind: ActionKind, at: string) {
    this.taking = { item, kind, at };
  }
  choose = (room: string, topic: string, patch: Partial<TopicChoice> & { drop?: (keyof TopicChoice)[] }) => attempt(() => api.chooseChat(room, topic, patch));
  /** Geçilen, çözülen ve kaynak olarak saklanan konu özetten çekilir, aramada kalır. Yeni istek ya da değişiklik gelince geri döner. */
  async put(i: Pick<ChatItem, 'room' | 'topic'>, state: 'skipped' | 'solved' | 'kept') {
    this.taking = null;
    await this.choose(i.room, i.topic, { state });
    a.say(state === 'skipped' ? 'Geçildi, aramada duruyor.' : state === 'solved' ? 'Çözüldü, özetten çekildi.' : 'İş açılmadan saklandı. Filtreler’deki “Yalnız sakladıklarım” ile bulursun.', { about: '', act: { label: 'Geri al', run: () => void this.choose(i.room, i.topic, { drop: ['state', 'at', 'sign'] }) } });
  }
  follow(room: string, topic: string, on: boolean) {
    return this.choose(room, topic, on ? { state: 'followed' } : { drop: ['state', 'at', 'sign'] });
  }
  rangeText = rangeText;
}
export const desk = new ChatScreen();
