// Rocket.Chat eşitlemesi: hangi oda ne zaman, hangi aralıkla okunur. Adım adım ilerler, her adım tek istektir; program nerede kapanırsa kapansın kaldığı sayfadan sürer.
// Yalnız okur. İlk kurulumda son 14 gün alınır, sonrasında her oda son eksiksiz okunduğu andan bugüne tamamlanır. Yaşı yüzünden hiçbir mesaj silinmez.
import { CHAT } from '../core/chat/limits.ts';
import type { Held, Waiting } from '../core/chat/box.ts';
import { list, readMember, readPost, row, time, type Member, type Read as ReadPost } from '../core/chat/message.ts';
import type { Pace, Post, RoomKind } from '../core/chat/types.ts';
import { newSync, type ChatArchive, type RoomRow, type RoomSync, type Scan } from './chat-archive.ts';
import type { Clock } from './clock.ts';
import { RocketError, type Access, type Read, type RocketClient } from './rocket-client.ts';
import { Resting, Stopped, type Rank } from './rocket-queue.ts';

export const HISTORY: Record<RoomKind, Read> = { channel: 'channels.history', group: 'groups.history', dm: 'im.history' };
/** Ekranın durumu: Chat açık, başka ekran açık, tepside. */
export type Seen = 0 | 1 | 2;

export interface SyncView {
  busy: boolean;
  /** Son eksiksiz tur, bu bilgisayarın saatiyle. */
  at: number | null;
  /** Hazır konuşma, toplam ve okunamayanlar. */
  ready: number; total: number; missing: number; missingDms: number;
  problem: string | null;
  /** Şimdi sorulamıyorsa nedeni ve yeniden sorulacak an. */
  rest: Waiting | null;
}
/** Eşitlemenin oda dışındaki yeri. Arşivde durur. */
interface Course {
  /** Oda listesinin sunucu saatiyle okunduğu son an. */
  rooms: number | null;
  members: number; all: number; at: number | null;
  turn: number;
  /** Değişim akışı bu sürümde yok. */
  noSync?: true;
}
const fresh: Course = { rooms: null, members: 0, all: 0, at: null, turn: 0 };

export interface SyncOptions {
  client: RocketClient; clock: Clock; archive: ChatArchive; access: () => Promise<Access | null>;
  pace: () => Pace; dms: () => boolean; seen: () => Seen;
  /** Yaklaşan davetlerin odaları. */
  watched: () => ReadonlySet<string>;
  onPosts: (room: string, changed: Post[], gone: { id: string; topic: string }[]) => void;
  /** Odanın ilk okuması bitti ya da odaya erişim değişti. */
  onRoom: (room: string) => void;
  onView: () => void;
  onRefused: () => void;
  /** Ekrana girişte ve “Yenile”de iki kontrol arasındaki en kısa süre. Denemelerde sıfırdır. */
  enter?: number | undefined;
  log?: (where: string, error: unknown) => void;
}

export class ChatSync {
  #o: SyncOptions;
  #work: Promise<void> | null = null;
  #stop = new AbortController();
  #problem: string | null = null;
  /** Kullanıcı istedi: süresi dolmamış olsa da yeni tur başlar. */
  #asked = false;
  #checked = false;
  /** Değişim akışı olmayan sunucuda, süren sayfalamanın gördükleri. */
  #seen = new Map<string, Set<string>>();

  constructor(options: SyncOptions) {
    this.#o = options;
  }
  get #course(): Course {
    return { ...fresh, ...this.#o.archive.meta<Course>('course') };
  }
  #keep(patch: Partial<Course>) {
    this.#o.archive.setMeta('course', { ...this.#course, ...patch });
  }
  get #start() {
    return this.#o.archive.start!;
  }
  get #rows(): RoomRow[] {
    return [...this.#o.archive.rooms.values()].filter((r) => r.room.kind !== 'dm' || this.#o.dms());
  }
  get #period() {
    const pace = this.#o.pace();
    return pace === 'paused' ? Infinity : CHAT.every[pace][this.#o.seen()]!;
  }
  get view(): SyncView {
    const rows = this.#rows.filter((r) => r.sync.state !== 'left'), lost = rows.filter((r) => r.sync.state === 'denied' || r.sync.problem);
    return {
      busy: this.#work !== null, at: this.#course.at, ready: rows.filter((r) => r.sync.done !== null && !lost.includes(r)).length, total: rows.length,
      missing: lost.length, missingDms: lost.filter((r) => r.room.kind === 'dm').length, problem: this.#problem, rest: this.#o.client.queue.resting(this.#start.url),
    };
  }

  /** Her dakika, uykudan dönünce ve ekran değişince. Süresi gelmediyse ve yarım okuma yoksa istek gitmez. */
  tick() {
    if (this.#stop.signal.aborted || this.#o.pace() === 'paused') return;
    if (this.#due() || this.#next()) this.#go();
  }
  /** Chat’e girildi ya da “Yenile” denildi. Son bir dakikada bakıldıysa yeniden sorulmaz. İstek gitmediyse nedenini döndürür. */
  enter(asked = false): Held {
    const { at } = this.#course;
    if (this.#stop.signal.aborted || (this.#o.pace() === 'paused' && !asked)) return null;
    if (at === null || this.#o.clock.now() - at >= (this.#o.enter ?? CHAT.enter)) this.#asked = true;
    if (!this.#asked && !this.#next()) return 'recent';
    this.#go(asked);
    return this.#work ? null : 'rest';
  }
  /** Tek odaya şimdi bak: “Son durumu kontrol et”. */
  async check(room: string): Promise<void> {
    const r = this.#o.archive.rooms.get(room);
    if (!r || r.sync.state !== 'ok' || r.sync.scan) return;
    const access = await this.#o.access();
    if (access) await this.#delta(access, r, 'user');
  }
  /** Yolda olan istek de bırakılır, geç gelen yanıt kullanılmaz. */
  stop() {
    this.#stop.abort();
  }
  get done(): Promise<void> {
    return this.#work ?? Promise.resolve();
  }

  #due() {
    const { at } = this.#course;
    return this.#asked || at === null || this.#o.clock.now() - at >= this.#period - 1000;
  }
  #go(user = false) {
    if (this.#work) return;
    if (this.#o.client.queue.resting(this.#start.url, user ? 'user' : 'fresh')) return this.#o.onView();
    this.#work = this.#run(user).catch((error) => {
      if (error instanceof Stopped || this.#stop.signal.aborted) return;
      if (error instanceof RocketError && error.about === 'key') this.#o.onRefused();
      if (!(error instanceof RocketError) && !(error instanceof Resting)) this.#o.log?.('sohbet eşitleme', error);
      this.#problem = error instanceof RocketError || error instanceof Resting ? error.message : 'Mesajlar okunurken beklenmeyen bir sorun oluştu.';
    }).finally(() => {
      this.#work = null;
      if (!this.#stop.signal.aborted) this.#o.onView();
    });
    this.#o.onView();
  }
  async #run(user: boolean) {
    const access = await this.#o.access();
    if (!access) throw new RocketError('Rocket.Chat’e yeniden bağlan.', 'key');
    if (!this.#checked) {
      const me = row(await this.#get(access, 'me', {}, user ? 'user' : 'fresh'));
      if (me._id !== this.#start.user) throw new RocketError('Rocket.Chat başka bir hesapla yanıt verdi. Yeniden bağlan.');
      this.#checked = true;
    }
    for (;;) {
      if (this.#stop.signal.aborted) return;
      if (this.#due()) await this.#look(access);
      else {
        const step = this.#next();
        if (!step) break;
        await step(access);
      }
    }
    this.#problem = null;
  }
  async #get(access: Access, path: Read, query: Record<string, string>, rank: Rank) {
    const reply = await this.#o.client.get(access, path, query, { rank, signal: this.#stop.signal });
    if (this.#stop.signal.aborted) throw new Stopped();
    return reply;
  }

  // Oda listesi

  /** Turun başı: hangi odalarda hareket var, üyelik değişti mi? */
  async #look(access: Access) {
    const { archive, clock } = this.#o, course = this.#course, now = clock.now();
    const first = !archive.rooms.size || course.rooms === null, whole = first || now - course.all >= CHAT.all;
    const top = this.#o.client.serverNow(access.url);
    const rooms = row(await this.#get(access, 'rooms.get', course.rooms === null || whole ? {} : { updatedSince: new Date(course.rooms - CHAT.overlap).toISOString() }, this.#asked ? 'user' : 'fresh'));
    const updated = new Map(list(rooms.update).map((r) => [String(row(r)._id), r]));
    this.#asked = false;
    const unknown = [...updated.keys()].some((id) => !archive.rooms.has(id));
    if (whole || unknown || now - course.members >= CHAT.members) await this.#members(access, updated, whole, now);
    for (const [id, raw] of updated) {
      const known = archive.rooms.get(id), moved = known ? Math.max(time(row(raw)._updatedAt) ?? 0, time(row(raw).lm) ?? 0) : 0;
      if (!known || known.sync.state === 'left' || moved <= known.sync.moved) continue;
      const read = readMember({ t: { channel: 'c', group: 'p', dm: 'd' }[known.room.kind], rid: id, fname: known.room.kind === 'dm' ? known.room.name : undefined }, raw, access.user);
      archive.saveRoom(read && known.room.kind !== 'dm' ? { ...known.room, name: read.room.name } : known.room, { ...known.sync, moved, dirty: true });
    }
    // Üyelik okuması başarısızsa buraya gelinmez, liste zamanı ilerlemez.
    this.#keep({ rooms: top, at: clock.now() });
    this.#o.onView();
  }
  async #members(access: Access, rooms: Map<string, unknown>, whole: boolean, now: number) {
    const { archive } = this.#o, { members } = this.#course;
    const reply = row(await this.#get(access, 'subscriptions.get', whole || !members ? {} : { updatedSince: new Date(this.#o.client.serverNow(access.url) - (now - members) - CHAT.overlap).toISOString() }, 'fresh'));
    if (!Array.isArray(reply.update)) throw new RocketError('Rocket.Chat’in oda listesi okunamadı.');
    const seen = new Set<string>();
    for (const sub of reply.update) {
      const id = String(row(sub).rid ?? ''), member = readMember(sub, rooms.get(id), access.user);
      if (!member) continue;
      seen.add(member.room.id);
      this.#join(member);
    }
    if (whole || !members) {
      // Boş liste üyeliklerin bittiğini kanıtlamaz.
      if (seen.size) for (const r of [...archive.rooms.values()]) if (!seen.has(r.room.id) && r.sync.state !== 'left') await this.#lost(access, r);
      this.#keep({ members: now, all: now });
    } else this.#keep({ members: now, ...(list(reply.remove).length && { all: 0 }) });
  }
  #join({ room, moved, signal }: Member) {
    const { archive } = this.#o, known = archive.rooms.get(room.id), top = this.#o.client.serverNow(this.#start.url);
    if (!known) return archive.saveRoom(room, newSync(this.#start.floor, archive.rooms.size && this.#course.rooms ? top : this.#start.at, moved, signal));
    const people = room.people.length ? room.people : known.room.people, back = known.sync.state !== 'ok';
    // Çıkınca içeriği silinmiş oda dönünce yeni oda gibi baştan okunur, yoksa eski mesajları hiç gelmezdi.
    const sync: RoomSync = back && !archive.spans(room.id).length ? newSync(this.#start.floor, top, known.sync.moved, signal)
      : { ...known.sync, signal, ...(back && { state: 'ok', problem: null, dirty: true, ...(known.sync.done === null && !known.sync.scan && { scan: newSync(this.#start.floor, top, 0, false).scan }) }) };
    archive.saveRoom({ ...room, people }, sync);
    if (back) this.#o.onRoom(room.id);
  }
  /** Listede artık yok. İçerik ancak sunucu da göstermiyorsa silinir. */
  async #lost(access: Access, r: RoomRow) {
    const { archive } = this.#o;
    let open = true;
    try {
      await this.#get(access, HISTORY[r.room.kind], { roomId: r.room.id, count: '1' }, 'fresh');
    } catch (error) {
      if (!(error instanceof RocketError) || error.about !== 'message') throw error;
      open = false;
    }
    if (!open) archive.purge(r.room.id);
    archive.saveSync(r.room.id, { ...r.sync, state: 'left', scan: null, dirty: false, problem: null });
    this.#o.onRoom(r.room.id);
  }

  // Sıradaki adım

  #next(): ((access: Access) => Promise<void>) | null {
    const now = this.#o.clock.now(), rows = this.#rows.filter((r) => r.sync.state === 'ok');
    const first = (a: RoomRow, b: RoomRow) => Number(b.room.kind === 'dm' || b.sync.signal) - Number(a.room.kind === 'dm' || a.sync.signal) || b.sync.moved - a.sync.moved;
    // Tamamlanmış odaların yeni değişiklikleri, yarım kalan geçmişten önce gelir.
    const dirty = rows.filter((r) => r.sync.dirty && !r.sync.scan && r.sync.done !== null).sort(first)[0];
    if (dirty) return (access) => this.#delta(access, dirty, 'fresh');
    const scan = rows.filter((r) => r.sync.scan && !r.sync.problem).sort((a, b) => a.sync.scan!.pages - b.sync.scan!.pages || first(a, b))[0];
    if (scan) return (access) => this.#page(access, scan);
    const watched = this.#o.watched(), soon = rows.find((r) => watched.has(r.room.id) && r.sync.done !== null && now - r.sync.checked >= CHAT.watch);
    if (soon) return (access) => this.#delta(access, soon, 'fresh');
    // Oda özetine yansımayan eski düzenleme ve silmeler için sırayla, dakikada en çok bir oda.
    if (now - this.#course.turn < CHAT.turn - 1000) return null;
    const old = rows.filter((r) => r.sync.done !== null && now - r.sync.checked >= CHAT.round).sort((a, b) => a.sync.checked - b.sync.checked)[0];
    return old ? (access) => { this.#keep({ turn: now }); return this.#delta(access, old, 'fresh'); } : null;
  }

  // Bir odanın değişiklikleri

  async #delta(access: Access, r: RoomRow, rank: Rank): Promise<void> {
    const { archive, client } = this.#o, id = r.room.id, { done, stream } = r.sync, { floor } = this.#start, top = client.serverNow(access.url), { noSync } = this.#course;
    // Uzun ara önce gönderim zamanına göre sayfalanır, eski mesajların düzenlemeleri ve silinenleri ardından akıştan alınır.
    if (top - done! > CHAT.long || noSync) {
      const from = Math.max(floor, Math.min(done! - CHAT.overlap, noSync ? top - CHAT.long : Infinity));
      return archive.saveSync(id, { ...r.sync, scan: { from, to: top, latest: top, skip: 0, pages: 0 } });
    }
    const from = Math.max(stream - CHAT.overlap, floor);
    let reply: Record<string, unknown>;
    try {
      reply = row(row(await this.#get(access, 'chat.syncMessages', { roomId: id, lastUpdate: new Date(from).toISOString() }, rank)).result);
    } catch (error) {
      if (error instanceof RocketError && error.about === 'missing') return this.#keep({ noSync: true });
      return this.#failed(r, error);
    }
    if (!Array.isArray(reply.updated)) return this.#keep({ noSync: true });
    const sync: RoomSync = { ...archive.rooms.get(id)!.sync, done: top, stream: top, dirty: false, checked: this.#o.clock.now(), problem: null };
    this.#save(id, reply.updated, { from: -Infinity, to: Infinity }, { sync, span: { room: id, from: Math.max(done! - CHAT.overlap, floor), to: top }, gone: list(reply.deleted).map((x) => String(row(x)._id ?? '')).filter(Boolean) });
  }
  /** Geçmişin bir sayfası, yeniden eskiye. Kaldığı yer sayfayla birlikte yazılır. */
  async #page(access: Access, r: RoomRow): Promise<void> {
    const { archive } = this.#o, id = r.room.id, scan = r.sync.scan!;
    let found: PageRead;
    try {
      found = await readPage((query) => this.#get(access, HISTORY[r.room.kind], query, 'scan'), id, scan);
    } catch (error) {
      return this.#failed(r, error);
    }
    const now = archive.rooms.get(id)!.sync, { next, rows, stuck } = found, whole = !next && !stuck;
    const sync: RoomSync = { ...now, scan: next, problem: stuck ? 'Sunucu bu konuşmanın eski mesajlarını göndermedi, o bölüm eksik kaldı.' : null };
    if (whole || stuck) {
      sync.done = scan.to;
      sync.scan = null;
      sync.checked = this.#o.clock.now();
      // Okurken yazılanlar ve düzenlenenler bir sonraki adımda akıştan alınır.
      sync.dirty = !this.#course.noSync;
    }
    const span = next || whole ? { room: id, from: next ? next.latest : scan.from, to: scan.to } : null;
    this.#save(id, rows, scan, { sync, gone: this.#absent(id, scan, rows, whole), ...(span && { span }) });
    if (whole || stuck) this.#o.onRoom(id);
    this.#o.onView();
  }
  /** Akış yoksa: baştan sona bu oturumda okunan aralıkta artık görünmeyen mesaj silinmiştir. Yarım okuma silme kanıtı değildir. */
  #absent(id: string, scan: Scan, rows: unknown[], whole: boolean): string[] {
    if (!this.#course.noSync) return [];
    if (!scan.pages) this.#seen.set(id, new Set());
    const seen = this.#seen.get(id);
    for (const m of rows) seen?.add(String(row(m)._id));
    if (!whole || !seen) return [];
    this.#seen.delete(id);
    return this.#o.archive.since(id, scan.from).filter(({ post }) => post.at <= scan.to && !seen.has(post.id)).map((x) => x.post.id);
  }
  #save(room: string, rows: unknown[], within: { from: number; to: number }, rest: { sync: RoomSync; span?: { room: string; from: number; to: number }; gone?: string[] }) {
    const { reads, gone } = postsIn(rows, room, within, this.#o.archive);
    const saved = this.#o.archive.save({ room, reads, ...rest, gone: [...(rest.gone ?? []), ...gone] });
    if (saved.changed.length || saved.gone.length) this.#o.onPosts(room, saved.changed, saved.gone);
  }
  /** Yalnız bu odaya özgü sorun öbürlerini durdurmaz. */
  async #failed(r: RoomRow, error: unknown) {
    if (!(error instanceof RocketError) || (error.about !== 'message' && error.about !== 'missing')) throw error;
    const { archive } = this.#o, { sync } = archive.rooms.get(r.room.id)!;
    archive.saveSync(r.room.id, { ...sync, state: 'denied', dirty: true, problem: 'Bu konuşmaya erişilemedi.' });
    // Üyelik yeniden okunur: bittiyse içerik silinir, sürüyorsa oda geri açılır.
    this.#keep({ all: Math.min(this.#course.all, this.#o.clock.now() - CHAT.all + CHAT.round) });
    this.#o.onRoom(r.room.id);
  }
}

/** Sunucunun satırlarından yalnız bu odanın ve istenen aralığın mesajları. */
export function postsIn(rows: unknown[], room: string, within: { from: number; to: number }, archive: Pick<ChatArchive, 'people'>): { reads: ReadPost[]; gone: string[] } {
  const names = new Map([...archive.people.values()].map((p) => [p.username, p.id])), reads: ReadPost[] = [], gone: string[] = [];
  for (const raw of rows) {
    const x = readPost(raw, (name) => names.get(name) ?? null);
    if (!x) continue;
    if ('gone' in x) gone.push(x.gone);
    else if (x.post.room === room && x.post.at >= within.from && x.post.at <= within.to) reads.push(x);
  }
  return { reads, gone };
}
export interface PageRead { rows: unknown[]; next: Scan | null; stuck: boolean }
/** Bir geçmiş sayfası. Aynı zaman damgalı mesajlar sayfa sınırında kaybolmaz, ilerlemeyen sunucuda döngü kesilir. */
export async function readPage(get: (query: Record<string, string>) => Promise<unknown>, roomId: string, scan: Scan): Promise<PageRead> {
  const reply = row(await get({
    roomId, latest: new Date(scan.latest).toISOString(), oldest: new Date(scan.from).toISOString(), inclusive: 'true', count: String(CHAT.page), offset: String(scan.skip), showThreadMessages: 'true',
  }));
  if (!Array.isArray(reply.messages)) throw new RocketError('Bu konuşma okunamadı.', 'message');
  const rows: unknown[] = reply.messages, times = rows.map((m) => time(row(m).ts)).filter((x) => x !== null), oldest = Math.min(...times);
  // Yuvarlak sayıda biten kısa sayfa, sunucunun kendi sayfa sınırı olabilir.
  const short = rows.length < CHAT.page && !(rows.length >= 20 && rows.length % 5 === 0);
  if (!times.length || short || oldest < scan.from) return { rows, next: null, stuck: false };
  // Sınırdan yeni satır, sunucunun tarih koşulunu uygulamadığını gösterir.
  if (oldest > scan.latest || scan.pages > 5000) return { rows, next: null, stuck: true };
  const same = times.filter((t) => t === oldest).length, next: Scan = oldest < scan.latest ? { ...scan, latest: oldest, skip: same, pages: scan.pages + 1 } : { ...scan, skip: scan.skip + rows.length, pages: scan.pages + 1 };
  return { rows, next, stuck: false };
}
