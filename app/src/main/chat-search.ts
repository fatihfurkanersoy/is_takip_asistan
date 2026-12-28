// Arama. Yazarken yalnız bu bilgisayardaki arşive bakılır. Daha eski bir dönem ancak kullanıcı “AI ile bul”da açıkça isteyince Rocket.Chat’ten okunur.
// Önce arşivin kapsamına bakılır, yalnız eksik bölüm istenir. Düzenli eşitlemenin kaldığı yer değişmez.
import { pastRange, stemOf, type Asked } from '../core/chat/ask.ts';
import { bestVersion } from '../core/chat/latest.ts';
import type { ChatFound, ChatHit, ChatPast } from '../core/chat/box.ts';
import { list, row } from '../core/chat/message.ts';
import { clash, isEmpty, matcher, soughtIn, wordTest, type Indexed, type SearchContext } from '../core/chat/search.ts';
import type { ChatQuery, Post } from '../core/chat/types.ts';
import { dayAt, instant } from '../core/dates.ts';
import { type readBy, roomPath } from '../core/rocket.ts';
import { fold } from '../core/text.ts';
import type { ChatArchive, RoomRow } from './chat-archive.ts';
import { HISTORY, postsIn, readPage } from './chat-sync.ts';
import type { ChatTopics } from './chat-topics.ts';
import { RocketError, type Access, type Read, type RocketClient } from './rocket-client.ts';
import { Resting, Stopped } from './rocket-queue.ts';

export interface SearchOptions {
  archive: ChatArchive; ctx: SearchContext;
  /** Görünebilen odalar: özel mesajlar kapalıysa onlar yoktur. */
  visible: (room: string) => boolean;
  /** Bu hesabın okuyup projeye sakladığı iletiler (`readBy`). */
  saved: () => ReturnType<typeof readBy>;
  now: () => number;
}
/** Dönemin bu bilgisayarda olmayan bölümleri. Son kontrolden sonrası düzenli eşitlemenin işidir, eksik sayılmaz. */
export const gapsOf = (archive: ChatArchive, r: RoomRow, from: number, to: number) => archive.missing(r.room.id, from, Math.min(to, r.sync.done ?? archive.start!.floor));
/** Sorunun bakabileceği konuşmalar: okunabilen odalardan seçilen kanala, kişiye ve özel mesaj koşuluna uyanlar. */
const roomsFor = (archive: ChatArchive, visible: (room: string) => boolean, q: ChatQuery) =>
  [...archive.rooms.values()].filter(({ room: r, sync }) => sync.state === 'ok' && visible(r.id) && (!q.rooms.length || q.rooms.includes(r.id)) && !q.notRooms.includes(r.id) && (r.kind === 'dm' || (!q.with.length && q.quick !== 'dm')) && (!q.with.length || r.people.some((p) => q.with.includes(p))));
/** Arşivin hepsinde arama. Ağa çıkmaz, modele sormaz. */
export class ChatSearch {
  #o: SearchOptions;
  constructor(options: SearchOptions) {
    this.#o = options;
  }
  async #all(): Promise<Indexed[]> {
    return (await this.#o.archive.posts()).filter((x) => this.#o.visible(x.post.room));
  }
  async matches(q: ChatQuery): Promise<Post[]> {
    const ok = matcher(q, this.#o.ctx);
    return (await this.#all()).filter(ok).map((x) => x.post);
  }
  /** Ek almış sözcük arşivde hiç geçmiyorsa kökü aranır. Tırnak içi olduğu gibi kalır. */
  async settle(asked: Asked): Promise<Asked> {
    const { text, any } = asked.query;
    if (!text && !any.length) return asked;
    const all = await this.#all(), known = (w: string) => { const f = fold(w); return all.some((x) => x.text.includes(f) || x.names.includes(f)); };
    const root = (term: string) => term.replace(/"[^"]*"|[^\s"]+/g, (w) => (w.startsWith('"') || stemOf(w) === w || known(w) ? w : stemOf(w)));
    return { ...asked, query: { ...asked.query, text: root(text), any: any.map((g) => g.map(root)) } };
  }
  /** Sorulan dönemin Rocket.Chat’ten okunabilecek eksik bir bölümü var mı? */
  lacks(q: ChatQuery, from: number, to: number): boolean {
    return roomsFor(this.#o.archive, this.#o.visible, q).some((r) => gapsOf(this.#o.archive, r, from, to).length > 0);
  }
  async find(q: ChatQuery, { offset = 0, limit = 50, latest = false } = {}): Promise<ChatFound> {
    const { archive, ctx } = this.#o, all = await this.#all(), hits = all.filter(matcher(q, ctx)), saved = await this.#kept(q);
    // Binlerce sonuçtan yalnız görünen sayfanın konusu okunur.
    const rows: { at: number; hit: () => ChatHit }[] = [...hits.map((x) => ({ at: x.post.at, hit: () => this.#hit(x) })), ...saved.map((h) => ({ at: h.kind === 'post' ? h.post.at : instant(h.day, 720), hit: () => h }))];
    if (saved.length) rows.sort((a, b) => b.at - a.at);
    const best = latest ? bestVersion(hits.map((x) => x.post), (p) => archive.topicPosts(p.room, archive.topicOf(p.room, p.id) || p.id)) : null;
    const { oldest } = archive.stats, from = q.since ? instant(q.since) : null;
    return {
      total: rows.length, hits: rows.slice(offset, offset + limit).map((r) => r.hit()), clash: rows.length || isEmpty(q) ? null : clash(all, q, ctx),
      best: best && { room: best.post.room, topic: archive.topicOf(best.post.room, best.post.id) || best.post.id, post: best.post.id, file: best.file, from: best.post.from, at: best.post.at, why: best.why.text, later: hits.some((x) => x.post.at > best.post.at && x.post.files.length > 0) },
      oldest, gaps: from !== null && [...archive.rooms.values()].some((r) => this.#o.visible(r.room.id) && gapsOf(archive, r, from, q.until ? instant(q.until, 1440) - 1 : this.#o.now()).length > 0),
    };
  }
  #hit({ post, topic: known }: Indexed): ChatHit {
    const { archive, ctx } = this.#o, topic = known || post.id, row = archive.topic(post.room, topic);
    return { kind: 'post', post, topic, head: ctx.head(post, known), project: ctx.project(post, known), version: row?.version ?? '', choice: row?.choice ?? {} };
  }
  /** Bağlantısı yapıştırılarak saklanmış iletiler. Arşivde de varsa kopyası sayılmaz: bir kez görünür, odası görünmüyorsa hiç görünmez. */
  async #kept(q: ChatQuery): Promise<ChatHit[]> {
    if (q.quick || q.with.length || q.tagged.length || q.heads.length || q.file || q.kept || isEmpty(q)) return [];
    const paths = (ids: string[]) => new Set(ids.flatMap((id) => {
      const room = this.#o.archive.rooms.get(id)?.room;
      if (!room || !this.#o.visible(id)) return [];
      return room.kind === 'dm' ? ['/direct/' + id] : ['/' + room.kind + '/' + room.name];
    }));
    const include = paths(q.rooms), exclude = paths(q.notRooms);
    const said = wordTest(q), namesOf = (ids: string[]) => ids.map((id) => this.#o.archive.people.get(id)?.name).filter((x) => x !== undefined).map(fold), from = namesOf(q.from), out = namesOf(q.notFrom), known = new Set((await this.#o.archive.posts()).map((x) => x.post.id));
    return this.#o.saved().filter(({ m, msgId }) => {
      if (q.rooms.length || exclude.size) {
        const path = roomPath(m.ref ?? '') ?? '';
        if ((q.rooms.length && !include.has(path)) || exclude.has(path)) return false;
      }
      const author = fold(m.author);
      return !known.has(msgId) && (!q.from.length || from.includes(author)) && !out.includes(author) && (!q.projects.length || q.projects.includes(m.projectId)) && (!q.since || m.day >= q.since) && (!q.until || m.day <= q.until) && said({ text: fold(m.text), names: '' });
    }).map(({ m }) => ({ kind: 'saved', id: m.id, text: m.text, author: m.author, day: m.day, projectId: m.projectId, ref: m.ref }));
  }
}

export interface PastOptions {
  archive: ChatArchive; search: ChatSearch; topics: ChatTopics; client: RocketClient; access: () => Promise<Access | null>;
  visible: (room: string) => boolean; months: () => number; today: () => string;
  onView: () => void; log?: (where: string, error: unknown) => void;
}
/** Bir sözcük için bir odada en çok bu kadar sonuç sayfası, bir soruda en çok bu kadar konuşmanın yanıtları okunur. */
const PAGES = 4, TALKS = 8, COUNT = 50;
/** Kullanıcının tek seferlik geçmiş isteği. Sonuçlar geldikçe arşive yazılır, durdurulunca alınanlar kalır. */
export class PastSearch {
  view: ChatPast;
  readonly done: Promise<void>;
  #o: PastOptions;
  #asked: Asked;
  #stop = new AbortController();
  #skipped = new Set<string>();

  constructor(options: PastOptions, asked: Asked) {
    this.#o = options;
    this.#asked = asked;
    const { since, until } = this.#range;
    this.view = { state: 'running', since, until, rooms: 0, total: 0, skipped: 0, saved: 0, problem: null };
    this.done = this.#run().then(() => this.#report({ state: 'done' }), (error) => {
      if (error instanceof Stopped || this.#stop.signal.aborted) return this.#report({ state: 'stopped' });
      if (!(error instanceof RocketError) && !(error instanceof Resting)) this.#o.log?.('sohbet geçmişi', error);
      this.#report({ state: 'failed', problem: error instanceof RocketError || error instanceof Resting ? error.message : 'Geçmiş taranırken beklenmeyen bir sorun oluştu.' });
    });
  }
  get #range() {
    return pastRange(this.#asked.query, this.#o.today(), this.#o.months());
  }
  stop() {
    this.#stop.abort();
  }
  #report(patch: Partial<ChatPast>) {
    this.view = { ...this.view, ...patch };
    this.#o.onView();
  }
  /** Seçili oda ya da kişi kapsamı sınırlar. Yoksa kişinin yazdığı ve sorudaki adlara yakın odalar önce gelir. */
  #rooms(): RoomRow[] {
    const { archive, visible } = this.#o, { query: q } = this.#asked, words = soughtIn(q), all = roomsFor(archive, visible, q);
    const wrote = new Set<string>();
    for (const id of q.from) for (const r of all) if (r.room.people.includes(id) || archive.wrote(r.room.id, id)) wrote.add(r.room.id);
    const near = (r: RoomRow) => (wrote.has(r.room.id) ? 0 : 2) + (words.some((w) => fold(r.room.name).includes(w)) ? 0 : 1);
    return all.map((r) => ({ r, near: near(r) })).sort((a, b) => a.near - b.near || b.r.sync.moved - a.r.sync.moved).map((x) => x.r);
  }
  async #run() {
    await Promise.resolve();
    const { archive, search } = this.#o, { query, again } = this.#asked, { from, to } = this.#range, access = await this.#o.access();
    if (!access) throw new RocketError('Rocket.Chat’e yeniden bağlan.', 'key');
    const within: ChatQuery = { ...query, since: dayAt(from), until: dayAt(to), kept: false }, terms = termsOf(query), found = () => search.matches(within);
    let rooms = this.#rooms();
    // Son hâli sorulan sonuç zaten arşivdeyse yalnız onun odası yeniden okunur.
    const known = again ? await search.matches(query) : [];
    if (known.length) rooms = rooms.filter((r) => known.some((p) => p.room === r.room.id));
    this.#report({ total: rooms.length });
    for (const p of known.slice(0, TALKS)) await this.#talk(access, p, true);
    if (terms.length) for (const [i, r] of rooms.entries()) {
      this.#report({ rooms: i });
      const gaps = gapsOf(archive, r, from, to), least = again ? from : gaps[0]?.from, most = again ? to : gaps.at(-1)?.to;
      if (least === undefined || most === undefined) continue;
      const rest = terms.filter((term) => again || !archive.askedWords({ room: r.room.id, words: fold(term), from: least, to: most }));
      if (rest.length) await this.#aside(r, async () => { for (const term of rest) await this.#words(access, r, term, least, most); });
    }
    const hits = await found();
    for (const p of hits.slice(0, TALKS)) await this.#talk(access, p, again);
    // Sunucunun sözcük araması eklerin adına bakmayabilir. Aranan bulunmadıysa o dönem sayfa sayfa okunur.
    if (!again) for (const [i, r] of rooms.entries()) {
      this.#report({ rooms: i });
      if (terms.length && (await found()).length) break;
      for (const gap of gapsOf(archive, r, from, to)) await this.#aside(r, () => this.#pages(access, r, gap.from, gap.to));
    }
    this.#report({ rooms: rooms.length });
  }
  /** Bir odanın sorunu öbürlerini durdurmaz, yalnız sayılır. */
  async #aside(r: RoomRow, work: () => Promise<void>) {
    if (this.#skipped.has(r.room.id)) return;
    try {
      await work();
    } catch (error) {
      if (!(error instanceof RocketError) || (error.about !== 'message' && error.about !== 'missing')) throw error;
      if (error.about === 'message') this.#skipped.add(r.room.id);
      this.#report({ skipped: this.#skipped.size });
    }
  }
  async #get(access: Access, path: Read, query: Record<string, string>) {
    if (this.#stop.signal.aborted) throw new Stopped();
    const reply = row(await this.#o.client.get(access, path, query, { rank: 'scan', signal: this.#stop.signal }));
    if (this.#stop.signal.aborted) throw new Stopped();
    return reply;
  }
  #save(room: string, rows: unknown[], rest: { span?: { room: string; from: number; to: number }; words?: { room: string; words: string; from: number; to: number } } = {}, within = { from: -Infinity, to: Infinity }) {
    const { archive, topics } = this.#o, { reads, gone } = postsIn(rows, room, within, archive), saved = archive.save({ room, reads, gone, asked: true, ...rest });
    if (saved.changed.length || saved.gone.length) topics.adopt(room, saved.changed, saved.gone);
    this.#report({ saved: this.view.saved + saved.changed.length });
  }
  async #words(access: Access, r: RoomRow, term: string, from: number, to: number) {
    const room = r.room.id;
    for (let page = 0; page < PAGES; page++) {
      const rows = list((await this.#get(access, 'chat.search', { roomId: room, searchText: term, count: String(COUNT), offset: String(page * COUNT) })).messages), whole = rows.length < COUNT;
      this.#save(room, rows, whole ? { words: { room, words: fold(term), from, to } } : {}, { from, to });
      if (whole) return;
    }
  }
  async #pages(access: Access, r: RoomRow, from: number, to: number) {
    const room = r.room.id;
    for (let scan: Parameters<typeof readPage>[2] | null = { from, to, latest: to, skip: 0, pages: 0 }; scan; ) {
      const { next, rows, stuck } = await readPage((query) => this.#get(access, HISTORY[r.room.kind], query), room, scan);
      this.#save(room, rows, stuck ? {} : { span: { room, from: next ? next.latest : from, to } }, scan);
      scan = next;
    }
  }
  /** Bulunan mesajın ana mesajı ve yanıtları: düzeltme çoğu zaman yorumdadır. */
  async #talk(access: Access, p: Post, again: boolean) {
    const { archive } = this.#o, root = p.root ?? p.id, room = archive.rooms.get(p.room);
    if (!room || (!again && archive.askedWords({ room: p.room, words: `\n${root}`, from: 0, to: 0 }))) return;
    await this.#aside(room, async () => {
      if (again || !archive.post(p.room, root)) this.#save(p.room, [(await this.#get(access, 'chat.getMessage', { msgId: root })).message]);
      for (let offset = 0; offset < 4 * COUNT; offset += COUNT) {
        const rows = list((await this.#get(access, 'chat.getThreadMessages', { tmid: root, count: String(COUNT), offset: String(offset) })).messages);
        this.#save(p.room, rows, rows.length < COUNT ? { words: { room: p.room, words: `\n${root}`, from: 0, to: 0 } } : {});
        if (rows.length < COUNT) break;
      }
    });
  }
}
/** Sunucuya giden kısa sözcükler, kullanıcının cümlesi gönderilmez. Birlikte geçecek sözlerden biri yeter: varsa kod, yoksa en uzunu. En az biri geçecekse her seçenek ayrı sorulur. Hariç tutulan söz hiç gitmez, bu bilgisayarda süzülür. */
function termsOf(q: ChatQuery): string[] {
  const best = (text: string) => {
    const quoted = /"([^"]+)"/.exec(text)?.[1], words = (quoted ?? text).replace(/["/]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
    return words.find((w) => /\d/.test(w)) ?? words.sort((a, b) => b.length - a.length)[0] ?? '';
  };
  const one = best(q.text), fewest = q.any.reduce<string[] | null>((a, g) => (a && a.length <= g.length ? a : g), null) ?? [];
  return one ? [one] : [...new Set(fewest.map(best))].filter(Boolean);
}
