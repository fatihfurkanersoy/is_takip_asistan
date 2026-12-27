// Rocket.Chat mesajlarının bu bilgisayardaki kalıcı arşivi. Her sunucu ve hesabın dosyası ayrıdır, kişisel kayıtlardan, yedeklerden ve dışa aktarımdan uzak durur.
// Metin, ad ve onlardan çıkarılan her şey, anahtarı Windows’un koruduğu bir şifreyle saklanır. Açıkta yalnız kimlikler ve zamanlar durur.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import type { Read } from '../core/chat/message.ts';
import { searchable, type Indexed } from '../core/chat/search.ts';
import type { Head, Person, Post, Room, Topic, TopicChoice } from '../core/chat/types.ts';
import { Refusal } from '../core/commands.ts';
import type { Vault } from './outside.ts';

export const NO_GUARD = 'Windows bu bilgisayarda şifreli saklamaya izin vermiyor. Mesajlar açık metin olarak yazılmaz, bu yüzden Chat takibi başlayamadı.';
export const LOST_KEY = 'Mesaj arşivi başka bir Windows kullanıcısında ya da bilgisayarda oluşturulmuş, burada açılamıyor.';

/** Metni açan ve kapatan şifre. Yeri değişen satır açılmaz. */
export class Cipher {
  #key: Buffer;
  constructor(key: Buffer) {
    this.#key = key;
  }
  /** Saklanan bir sorguyu ele vermeden bulmaya yarayan ad. */
  tag(text: string) {
    return createHmac('sha256', this.#key).update(text).digest('hex').slice(0, 32);
  }
  seal(value: unknown, place: string): Uint8Array {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', this.#key, iv).setAAD(Buffer.from(place));
    const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]);
  }
  open(data: Uint8Array, place: string): unknown {
    const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength), d = createDecipheriv('aes-256-gcm', this.#key, b.subarray(0, 12)).setAAD(Buffer.from(place));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(d.update(b.subarray(28), undefined, 'utf8') + d.final('utf8'));
  }
}
/** Arşivin anahtarı. `fresh` yeni arşiv içindir; saklanamazsa anahtar verilmez, düz metne düşülmez. */
export async function archiveKey(vault: Vault, fresh: boolean): Promise<Buffer> {
  const saved = await vault.load().catch(() => null), key = saved ? Buffer.from(saved, 'base64') : null;
  if (key?.length === 32) return key;
  if (!fresh) throw new Refusal(LOST_KEY);
  const made = randomBytes(32);
  if (!(await vault.save(made.toString('base64')).catch(() => false))) throw new Refusal(NO_GUARD);
  return made;
}
/** Sunucu ve hesap birlikte arşivi belirler. */
export const accountOf = (url: string, user: string) => createHash('sha256').update(`${url}\n${user}`).digest('hex').slice(0, 20);
export const archiveFile = (folder: string, account: string) => path.join(folder, 'chat', `${account}.db`);

/** Tarih aralığını yeniden eskiye sayfalayan okuma. İki uç da dahildir. */
export interface Scan {
  from: number; to: number;
  /** Sonraki sayfa: bu andan geriye, aynı andaki ilk `skip` mesaj zaten alındı. */
  latest: number; skip: number; pages: number;
}
export interface RoomSync {
  /** `left`: üyelik bitti. `denied`: sunucu bu odayı şimdilik göstermiyor, içeriği gizlidir. */
  state: 'ok' | 'denied' | 'left';
  scan: Scan | null;
  /** Sunucunun saatiyle, buraya kadar eksiksiz okundu. */
  done: number | null;
  /** Düzenlemeler ve silinenler buraya kadar alındı. Uzun arada `done` önce ilerler. */
  stream: number;
  dirty: boolean;
  /** Değişiklikleri en son ne zaman soruldu ve odanın son hareketi. */
  checked: number; moved: number;
  /** Doğrudan etiket ya da okunmamış özel mesaj işareti. Yalnız okuma sırasını etkiler. */
  signal: boolean;
  /** Neden eksik kaldığı. */
  problem: string | null;
}
export const newSync = (from: number, to: number, moved: number, signal: boolean): RoomSync => ({ state: 'ok', scan: { from, to, latest: to, skip: 0, pages: 0 }, done: null, stream: to, dirty: false, checked: 0, moved, signal, problem: null });
export interface RoomRow { room: Room; sync: RoomSync }

export interface Start { at: number; floor: number; url: string; user: string; name: string; username: string }
export interface Cleared { from: number; to: number; dm: boolean }
export interface Span { room: string; from: number; to: number }
/** Aralığın, temizlenen dönemin dışında kalan parçaları. */
const outside = (s: Span, c: { from: number; to: number }): Span[] => [{ ...s, to: Math.min(s.to, c.from) }, { ...s, from: Math.max(s.from, c.to) }].filter((x) => x.from < x.to);
/** Tamamlanmış sözcük araması. Bütün odayı değil yalnız o sorguyu kapsar. */
export interface AskedWords { room: string; words: string; from: number; to: number }
export interface TopicRow extends Topic {
  choice: TopicChoice;
  /** Bu hâliyle modele soruldu ya da soruldu ve yanıt kullanılamadı. */
  asked: string | null;
}
export interface Batch {
  room: string; reads?: Read[];
  /** Silindiği sunucudan gelen mesajlar. */
  gone?: string[];
  sync?: RoomSync;
  span?: Span;
  words?: AskedWords;
  /** Kullanıcının istediği geçmiş araması: elle temizlenen dönem de yeniden alınabilir. */
  asked?: boolean;
}
export interface Saved { changed: Post[]; gone: { id: string; topic: string }[] }

const SCHEMA = 1, APPLICATION = 0x41434841;
const CREATE = `
  CREATE TABLE meta (key TEXT PRIMARY KEY, data BLOB NOT NULL) STRICT, WITHOUT ROWID;
  CREATE TABLE rooms (id TEXT PRIMARY KEY, data BLOB NOT NULL, sync TEXT NOT NULL) STRICT, WITHOUT ROWID;
  CREATE TABLE people (id TEXT PRIMARY KEY, data BLOB NOT NULL) STRICT, WITHOUT ROWID;
  CREATE TABLE posts (room TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, edited INTEGER NOT NULL, root TEXT, sender TEXT NOT NULL, topic TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY (room, id)) STRICT;
  CREATE INDEX posts_at ON posts (room, at);
  CREATE INDEX posts_topic ON posts (room, topic);
  CREATE TABLE gone (room TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (room, id)) STRICT, WITHOUT ROWID;
  CREATE TABLE topics (room TEXT NOT NULL, id TEXT NOT NULL, last INTEGER NOT NULL, live INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (room, id)) STRICT, WITHOUT ROWID;
  CREATE INDEX topics_live ON topics (live);
  CREATE TABLE spans (room TEXT NOT NULL, start INTEGER NOT NULL, stop INTEGER NOT NULL, PRIMARY KEY (room, start, stop)) STRICT, WITHOUT ROWID;
  CREATE TABLE words (id TEXT PRIMARY KEY, data BLOB NOT NULL) STRICT, WITHOUT ROWID;
`;
/** Sonraki sürümler sonuna ekler, var olan adım değişmez. */
const STEPS: string[] = [CREATE];

type Row = Record<string, string | number | Uint8Array | null>;
interface PostData { t: string; m?: string[]; f?: Post['files']; q?: string[]; l?: true }

export class ChatArchive {
  readonly file: string | null;
  #db: DatabaseSync;
  #cipher: Cipher;
  #sql = new Map<string, StatementSync>();
  #rooms = new Map<string, RoomRow>();
  #people = new Map<string, Person>();
  #live: Map<string, TopicRow> | null = null;
  #placed: Map<string, Pick<TopicRow, 'subject' | 'choice'>> | null = null;
  #index: Map<string, Indexed> | null = null;
  #sorted: Indexed[] | null = null;
  #loading: Promise<Indexed[]> | null = null;

  private constructor(db: DatabaseSync, cipher: Cipher, file: string | null) {
    this.#db = db;
    this.#cipher = cipher;
    this.file = file;
    for (const r of this.#all('SELECT id, data, sync FROM rooms')) this.#rooms.set(r.id as string, { room: this.#open(r.data, `rooms/${r.id}`), sync: JSON.parse(r.sync as string) as RoomSync });
    for (const r of this.#all('SELECT id, data FROM people')) this.#people.set(r.id as string, this.#open(r.data, `people/${r.id}`));
  }
  /** Dosya yoksa oluşturur. `file` boşsa arşiv yalnız bellektedir. */
  static open(file: string | null, key: Buffer): ChatArchive {
    if (file) fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new DatabaseSync(file ?? ':memory:');
    try {
      db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON; PRAGMA temp_store = MEMORY;');
      const at = Number((db.prepare('PRAGMA user_version').get() as Row).user_version);
      if (at > SCHEMA) throw new Refusal('Mesaj arşivi daha yeni bir Asistan sürümüyle açılmış. Asistan’ı güncelle.');
      if (at < SCHEMA) {
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const step of STEPS.slice(at)) db.exec(step);
          db.exec(`PRAGMA user_version = ${SCHEMA}; PRAGMA application_id = ${APPLICATION}; COMMIT`);
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }
      const cipher = new Cipher(key), check = db.prepare("SELECT data FROM meta WHERE key = 'check'").get() as Row | undefined;
      if (!check) db.prepare("INSERT INTO meta VALUES ('check', ?)").run(cipher.seal('chat', 'meta/check'));
      else {
        try {
          cipher.open(check.data as Uint8Array, 'meta/check');
        } catch {
          throw new Refusal(LOST_KEY);
        }
      }
      return new ChatArchive(db, cipher, file);
    } catch (error) {
      db.close();
      throw error;
    }
  }
  close() {
    this.forget();
    this.#sql.clear();
    if (this.#db.isOpen) this.#db.close();
  }
  get closed() {
    return !this.#db.isOpen;
  }

  // Yardımcılar

  #prep(sql: string) {
    let s = this.#sql.get(sql);
    if (!s) this.#sql.set(sql, (s = this.#db.prepare(sql)));
    return s;
  }
  #all(sql: string, ...values: (string | number | null)[]) {
    return this.#prep(sql).all(...values) as Row[];
  }
  #open<T>(data: unknown, place: string) {
    return this.#cipher.open(data as Uint8Array, place) as T;
  }
  #within<T>(work: () => T): T {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const out = work();
      this.#db.exec('COMMIT');
      return out;
    } catch (error) {
      this.#db.exec('ROLLBACK');
      // Bellekteki kopya yazılmamış olanı göstermesin.
      this.forget();
      throw error;
    }
  }
  meta<T>(key: string): T | null {
    const r = this.#prep('SELECT data FROM meta WHERE key = ?').get(key) as Row | undefined;
    return r ? this.#open<T>(r.data, `meta/${key}`) : null;
  }
  setMeta(key: string, value: unknown) {
    this.#prep('INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data').run(key, this.#cipher.seal(value, `meta/${key}`));
  }
  get start() {
    return this.meta<Start>('start');
  }

  // Odalar ve kişiler

  get rooms(): ReadonlyMap<string, RoomRow> {
    return this.#rooms;
  }
  get people(): ReadonlyMap<string, Person> {
    return this.#people;
  }
  saveRoom(room: Room, sync: RoomSync) {
    this.#prep('INSERT INTO rooms VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, sync = excluded.sync').run(room.id, this.#cipher.seal(room, `rooms/${room.id}`), JSON.stringify(sync));
    this.#rooms.set(room.id, { room, sync });
  }
  saveSync(id: string, sync: RoomSync) {
    this.#prep('UPDATE rooms SET sync = ? WHERE id = ?').run(JSON.stringify(sync), id);
    const row = this.#rooms.get(id);
    if (row) row.sync = sync;
  }
  savePerson(p: Person) {
    const known = this.#people.get(p.id);
    if (known?.name === p.name && known.username === p.username) return;
    this.#prep('INSERT INTO people VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data').run(p.id, this.#cipher.seal(p, `people/${p.id}`));
    this.#people.set(p.id, p);
  }

  // Mesajlar

  #post(r: Row): Post {
    const d = this.#open<PostData>(r.data, `posts/${r.room}/${r.id}`);
    return {
      id: r.id as string, room: r.room as string, at: r.at as number, edited: r.edited as number, root: r.root as string | null, from: r.sender as string,
      text: d.t, mentions: d.m ?? [], files: d.f ?? [], quotes: d.q ?? [], ...(d.l && { locked: d.l }),
    };
  }
  post(room: string, id: string): Post | null {
    const r = this.#prep('SELECT * FROM posts WHERE room = ? AND id = ?').get(room, id) as Row | undefined;
    return r ? this.#post(r) : null;
  }
  topicOf(room: string, id: string): string | null {
    return ((this.#prep('SELECT topic FROM posts WHERE room = ? AND id = ?').get(room, id) as Row | undefined)?.topic as string | undefined) ?? null;
  }
  /** Bu kişi bu odada yazmış mı? */
  wrote(room: string, person: string): boolean {
    return !!this.#prep('SELECT 1 FROM posts WHERE room = ? AND sender = ? LIMIT 1').get(room, person);
  }
  /** Konuşmanın mesajları, eskiden yeniye. */
  topicPosts(room: string, topic: string): Post[] {
    return this.#all('SELECT * FROM posts WHERE room = ? AND topic = ? ORDER BY at, id', room, topic).map((r) => this.#post(r));
  }
  /** Odanın verilen aralıktaki mesajları ve konuları, eskiden yeniye. */
  since(room: string, at: number, to = Number.MAX_SAFE_INTEGER): { post: Post; topic: string }[] {
    return this.#all('SELECT * FROM posts WHERE room = ? AND at >= ? AND at <= ? ORDER BY at, id', room, at, to).map((r) => ({ post: this.#post(r), topic: r.topic as string }));
  }
  assign(room: string, topics: ReadonlyMap<string, string>) {
    this.#within(() => {
      const put = this.#prep('UPDATE posts SET topic = ? WHERE room = ? AND id = ?');
      for (const [id, topic] of topics) put.run(topic, room, id);
    });
    for (const [id, topic] of topics) {
      const held = this.#index?.get(`${room}/${id}`);
      if (held) held.topic = topic;
    }
  }
  get cleared(): Cleared[] {
    return this.meta<Cleared[]>('cleared') ?? [];
  }

  /** Sayfayı, ilerlemeyi ve kapsamı aynı işlemde yazar. Eski bir sayfa daha yeni düzenlemenin üzerine yazamaz, silinen mesajı geri getiremez. */
  save({ room, reads = [], gone = [], sync, span, words, asked = false }: Batch): Saved {
    const kind = this.#rooms.get(room)?.room.kind, dropped = asked ? [] : this.cleared.filter((c) => !c.dm || kind === 'dm'), out: Saved = { changed: [], gone: [] };
    this.#within(() => {
      const find = this.#prep('SELECT edited, topic FROM posts WHERE room = ? AND id = ?'), dead = this.#prep('SELECT 1 FROM gone WHERE room = ? AND id = ?');
      const put = this.#prep(`INSERT INTO posts VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (room, id) DO UPDATE SET at = excluded.at, edited = excluded.edited, root = excluded.root, sender = excluded.sender, data = excluded.data`);
      for (const { post: p, person } of reads) {
        if (p.room !== room || dead.get(room, p.id) || dropped.some((c) => p.at >= c.from && p.at <= c.to)) continue;
        if (person) this.savePerson(person);
        const known = find.get(room, p.id) as Row | undefined;
        if (known && (known.edited as number) >= p.edited) continue;
        const data: PostData = { t: p.text, ...(p.mentions.length && { m: p.mentions }), ...(p.files.length && { f: p.files }), ...(p.quotes.length && { q: p.quotes }), ...(p.locked && { l: p.locked }) };
        // Konusu daha belirlenmedi: yanıt ana mesajına, öbürleri kendine bağlı başlar.
        put.run(room, p.id, p.at, p.edited, p.root, p.from, (known?.topic as string | undefined) ?? '', this.#cipher.seal(data, `posts/${room}/${p.id}`));
        out.changed.push(p);
        this.#keep(p, (known?.topic as string | undefined) ?? '');
      }
      for (const id of gone) {
        const known = find.get(room, id) as Row | undefined;
        this.#prep('INSERT OR IGNORE INTO gone VALUES (?, ?)').run(room, id);
        if (!known) continue;
        this.#prep('DELETE FROM posts WHERE room = ? AND id = ?').run(room, id);
        this.#drop(room, id);
        out.gone.push({ id, topic: known.topic as string });
      }
      if (sync) this.saveSync(room, sync);
      // Temizlenen dönemin mesajı alınmadı, o bölüm okunmuş sayılmaz.
      if (span) for (const s of dropped.reduce((parts, c) => parts.flatMap((p) => outside(p, c)), [span])) this.#addSpan(s);
      if (words) {
        const id = this.#cipher.tag(JSON.stringify([words.room, words.words, words.from, words.to]));
        this.#prep('INSERT OR REPLACE INTO words VALUES (?, ?)').run(id, this.#cipher.seal(words, `words/${id}`));
      }
    });
    return out;
  }

  // Kapsam

  /** Eksiksiz okunmuş aralıklar. Üst üste gelenler birleşir. */
  #addSpan({ room, from, to }: Span) {
    let start = from, stop = to;
    for (const s of this.spans(room)) if (s.from <= stop && s.to >= start) {
      start = Math.min(start, s.from);
      stop = Math.max(stop, s.to);
      this.#prep('DELETE FROM spans WHERE room = ? AND start = ? AND stop = ?').run(room, s.from, s.to);
    }
    this.#prep('INSERT OR IGNORE INTO spans VALUES (?, ?, ?)').run(room, start, stop);
  }
  spans(room: string): Span[] {
    return this.#all('SELECT start, stop FROM spans WHERE room = ? ORDER BY start', room).map((r) => ({ room, from: r.start as number, to: r.stop as number }));
  }
  /** Aralığın daha okunmamış parçaları. */
  missing(room: string, from: number, to: number): Span[] {
    const out: Span[] = [];
    let at = from;
    for (const s of this.spans(room)) {
      if (s.to < at || s.from > to) continue;
      if (s.from > at) out.push({ room, from: at, to: s.from });
      at = Math.max(at, s.to);
    }
    if (at < to) out.push({ room, from: at, to });
    return out;
  }
  /** Aynı sözcük bu odada bu aralık için eksiksiz arandı mı? */
  askedWords(x: AskedWords): boolean {
    return this.#all('SELECT id, data FROM words').some((r) => {
      const w = this.#open<AskedWords>(r.data, `words/${r.id}`);
      return w.room === x.room && w.words === x.words && w.from <= x.from && w.to >= x.to;
    });
  }

  // Konular

  #topic(r: Row): TopicRow {
    return this.#open(r.data, `topics/${r.room}/${r.id}`);
  }
  topic(room: string, id: string): TopicRow | null {
    const live = this.#live?.get(`${room}/${id}`);
    if (live) return live;
    const r = this.#prep('SELECT * FROM topics WHERE room = ? AND id = ?').get(room, id) as Row | undefined;
    return r ? this.#topic(r) : null;
  }
  /** Özette görünebilecek konular. Kapanan ve eskiyen gelişmeler bellekte tutulmaz. */
  get live(): ReadonlyMap<string, TopicRow> {
    return (this.#live ??= new Map(this.#all('SELECT * FROM topics WHERE live = 1').map((r) => [`${r.room}/${r.id}`, this.#topic(r)])));
  }
  /** Bütün konuların yeri: başlığa göre aramada, özette görünmeyenler de bilinsin. */
  get placed(): ReadonlyMap<string, Pick<TopicRow, 'subject' | 'choice'>> {
    return (this.#placed ??= new Map(this.#all('SELECT * FROM topics').map((r) => { const { subject, choice } = this.#topic(r); return [`${r.room}/${r.id}`, { subject, choice }]; })));
  }
  saveTopics(rows: readonly { topic: TopicRow; live: boolean }[]) {
    if (!rows.length) return;
    const all = this.live as Map<string, TopicRow>;
    this.#within(() => {
      const put = this.#prep('INSERT INTO topics VALUES (?, ?, ?, ?, ?) ON CONFLICT (room, id) DO UPDATE SET last = excluded.last, live = excluded.live, data = excluded.data');
      for (const { topic: t, live } of rows) put.run(t.room, t.id, t.last, live ? 1 : 0, this.#cipher.seal(t, `topics/${t.room}/${t.id}`));
    });
    for (const { topic: t, live } of rows) {
      this.#placed?.set(`${t.room}/${t.id}`, { subject: t.subject, choice: t.choice });
      if (live) all.set(`${t.room}/${t.id}`, t);
      else all.delete(`${t.room}/${t.id}`);
    }
  }
  dropTopic(room: string, id: string) {
    this.#prep('DELETE FROM topics WHERE room = ? AND id = ?').run(room, id);
    this.#live?.delete(`${room}/${id}`);
    this.#placed?.delete(`${room}/${id}`);
  }
  get heads(): Head[] {
    return this.meta<Head[]>('heads') ?? [];
  }

  // Arama

  #keep(p: Post, topic: string) {
    if (!this.#index) return;
    this.#index.set(`${p.room}/${p.id}`, searchable(p, topic));
    this.#sorted = null;
  }
  #drop(room: string, id: string) {
    if (this.#index?.delete(`${room}/${id}`)) this.#sorted = null;
  }
  /** Bütün mesajlar, yeniden eskiye. İlk istekte dilim dilim açılır, ana süreç takılmaz. */
  async posts(): Promise<Indexed[]> {
    if (!this.#index) {
      this.#loading ??= (async () => {
        const map = new Map<string, Indexed>();
        this.#index = map;
        try {
          for (let last = 0; ; ) {
            // Bu arada yeni gelen ve silinenler `map`e kendileri işlenir.
            const rows = this.#all('SELECT rowid AS no, * FROM posts WHERE rowid > ? ORDER BY rowid LIMIT 1500', last);
            for (const r of rows) map.set(`${r.room}/${r.id}`, searchable(this.#post(r), r.topic as string));
            if (rows.length < 1500) break;
            last = rows.at(-1)!.no as number;
            await new Promise((x) => setImmediate(x));
            if (this.closed || this.#index !== map) return [];
          }
          return [];
        } catch (error) {
          this.#index = null;
          throw error;
        }
      })().finally(() => (this.#loading = null));
      await this.#loading;
    } else if (this.#loading) await this.#loading;
    return (this.#sorted ??= [...(this.#index ?? new Map<string, Indexed>()).values()].sort((a, b) => b.post.at - a.post.at || (a.post.id < b.post.id ? 1 : -1)));
  }
  /** Aramanın bellekteki kopyasını bırakır. Sonraki arama yeniden açar. */
  rest() {
    if (this.#loading) return;
    this.#index = null;
    this.#sorted = null;
  }
  /** Bellekteki bütün kopyaları bırakır. */
  forget() {
    this.#index = null;
    this.#sorted = null;
    this.#live = null;
    this.#placed = null;
  }

  // Boyut ve temizlik

  get stats(): { posts: number; oldest: number | null; bytes: number } {
    const r = this.#prep('SELECT count(*) AS n, min(at) AS oldest FROM posts').get() as Row;
    const size = (x: string) => fs.statSync(x, { throwIfNoEntry: false })?.size ?? 0;
    return { posts: r.n as number, oldest: r.oldest as number | null, bytes: this.file ? size(this.file) + size(`${this.file}-wal`) : 0 };
  }
  #inRooms(dm: boolean) {
    return dm ? [...this.#rooms.values()].filter((r) => r.room.kind === 'dm').map((r) => r.room.id) : [...this.#rooms.keys()];
  }
  countFrom(room: string, at: number): number {
    return (this.#prep('SELECT count(*) AS n FROM posts WHERE room = ? AND at >= ?').get(room, at) as Row).n as number;
  }
  /** Aralıkta mesajı olan konular. */
  topicsIn(room: string, { from, to, dm }: Cleared): string[] {
    if (dm && this.#rooms.get(room)?.room.kind !== 'dm') return [];
    return this.#all('SELECT DISTINCT topic FROM posts WHERE room = ? AND at >= ? AND at <= ?', room, from, to).map((r) => r.topic as string).filter(Boolean);
  }
  countIn({ from, to, dm }: Cleared): number {
    return this.#inRooms(dm).reduce((n, room) => n + ((this.#prep('SELECT count(*) AS n FROM posts WHERE room = ? AND at >= ? AND at <= ?').get(room, from, to) as Row).n as number), 0);
  }
  /** Seçilen dönemi siler ve sonraki turda geri gelmesin diye saklar. Eşitlemenin kaldığı yer değişmez. */
  clear(range: Cleared) {
    this.#within(() => {
      for (const room of this.#inRooms(range.dm)) {
        for (const r of this.#all('SELECT DISTINCT topic FROM posts WHERE room = ? AND at >= ? AND at <= ?', room, range.from, range.to)) this.#prep('DELETE FROM topics WHERE room = ? AND id = ?').run(room, r.topic as string);
        this.#prep('DELETE FROM posts WHERE room = ? AND at >= ? AND at <= ?').run(room, range.from, range.to);
        const cut = this.spans(room);
        this.#prep('DELETE FROM spans WHERE room = ?').run(room);
        for (const { from, to } of cut.flatMap((s) => outside(s, range))) this.#prep('INSERT OR IGNORE INTO spans VALUES (?, ?, ?)').run(room, from, to);
      }
      this.#db.exec('DELETE FROM words');
      this.setMeta('cleared', [...this.cleared, range]);
    });
    this.forget();
    this.#db.exec('PRAGMA wal_checkpoint(TRUNCATE); VACUUM;');
  }
  /** Üyeliğin bittiği doğrulandı: odanın içeriği arşivden ve aramadan çıkar. */
  purge(room: string) {
    this.#within(() => {
      for (const table of ['posts', 'topics', 'spans', 'gone']) this.#prep(`DELETE FROM ${table} WHERE room = ?`).run(room);
      // Aranmış sözcüğün odası şifreli kısımdadır. Silinmezse, odaya dönünce aynı sözcük bir daha aranmazdı.
      for (const r of this.#all('SELECT id, data FROM words')) if (this.#open<AskedWords>(r.data, `words/${r.id}`).room === room) this.#prep('DELETE FROM words WHERE id = ?').run(r.id as string);
    });
    this.forget();
  }
  /** Dosyayı tümüyle siler. */
  static remove(file: string) {
    for (const x of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(x, { force: true });
  }
}
