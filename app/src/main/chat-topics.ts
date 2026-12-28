// Arşivdeki mesajlardan konular. Yeni ya da değişen mesajın yalnız kendi konuşması yeniden hesaplanır, bütün arşiv her açılışta okunmaz.
// Kurallar yapay zekâ olmadan sonuç verir. Modelin yanıtı ancak okuduğu mesajlar değişmediyse üzerine yazılır.
import { groupDirect, groupPosts } from '../core/chat/group.ts';
import { type HeadBook } from '../core/chat/heads.ts';
import { NOISE, readTopic } from '../core/chat/read.ts';
import type { Action, Post, Reading, TopicChoice } from '../core/chat/types.ts';
import { isLive } from '../core/chat/view.ts';
import type { Day } from '../core/dates.ts';
import { fold } from '../core/text.ts';
import type { ChatArchive, TopicRow } from './chat-archive.ts';

/** Yeni mesajın bağlanabileceği eski konuşmalar en çok bu kadar geridedir. */
const NEAR = 3 * 86_400_000;
/** Okuma kuralları değişince artırılır: güncelleyende özetteki konular bir kez yeni kurallarla okunur. */
export const RULES = 4;

export interface TopicsOptions {
  archive: ChatArchive; now: () => number; me: string;
  heads: () => HeadBook;
  /** Gelişmelerin göründüğü ilk gün. */
  from: () => Day;
  onChange: (rows: TopicRow[]) => void;
}
export class ChatTopics {
  #o: TopicsOptions;

  constructor(options: TopicsOptions) {
    this.#o = options;
  }
  names = (id: string) => this.#o.archive.people.get(id)?.name ?? 'Bilinmeyen kişi';

  onPosts(room: string, changed: readonly Post[], gone: readonly { id: string; topic: string }[]) {
    // İlk okuması süren odanın eski mesajları yeniden eskiye gelir. Yarım konuşmadan sonuç çıkarılmaz.
    if (this.#o.archive.rooms.get(room)?.sync.done === null) return;
    this.adopt(room, changed, gone);
  }
  /** Geçmiş aramasıyla gelen mesajlar da konuşmalarına yerleşir. Eskidikleri için özete girmezler. */
  adopt(room: string, changed: readonly Post[], gone: readonly { id: string; topic: string }[]) {
    const at = changed.map((p) => p.at);
    this.#group(room, at.length ? Math.min(...at) - NEAR : Infinity, at.length ? Math.max(...at) + NEAR : -Infinity, new Set(changed.map((p) => p.id)), gone.map((g) => g.topic));
  }
  /** Odanın ilk okuması bitti ya da uzun aradan sonra tamamlandı: konusu belirlenmemiş her mesaj yerini bulur. */
  onRoom(room: string) {
    const { archive } = this.#o, row = archive.rooms.get(room);
    if (row && row.sync.done !== null && row.sync.state === 'ok') this.#group(room, archive.start!.floor, Infinity, null, []);
    else this.#o.onChange([]);
  }
  #group(room: string, from: number, to: number, fresh: ReadonlySet<string> | null, touched: string[]) {
    const { archive } = this.#o, rows = from < Infinity ? archive.since(room, from, Math.min(to, Number.MAX_SAFE_INTEGER)) : [], known = new Map(rows.filter((r) => r.topic).map((r) => [r.post.id, r.topic]));
    const here = new Set(rows.map((r) => r.post.id));
    // Penceredeki yanıtın ana mesajı çok daha eski olabilir. Onun konusu arşivden sorulur.
    for (const { post: p } of rows) for (const id of [p.root, ...p.quotes]) if (id && !here.has(id) && !known.has(id)) { const topic = archive.topicOf(room, id); if (topic) known.set(id, topic); }
    const posts = rows.map((r) => r.post), group = archive.rooms.get(room)!.room.kind === 'dm' ? groupDirect : groupPosts, found = group(posts, known), moved = new Map(rows.filter((r) => found.get(r.post.id) !== r.topic).map((r) => [r.post.id, found.get(r.post.id)!]));
    if (moved.size) archive.assign(room, moved);
    const topics = new Set([...touched.filter(Boolean), ...moved.values(), ...rows.filter((r) => fresh?.has(r.post.id)).map((r) => found.get(r.post.id)!)]);
    this.#refresh([...topics].map((id) => ({ room, id })));
  }
  #refresh(list: readonly { room: string; id: string }[]) {
    const { archive } = this.#o, saved: { topic: TopicRow; live: boolean }[] = [];
    for (const { room, id } of list) {
      const posts = archive.topicPosts(room, id);
      if (!posts.length) archive.dropTopic(room, id);
      else saved.push(this.#row(room, id, posts, archive.topic(room, id)));
    }
    archive.saveTopics(saved);
    this.#o.onChange(saved.filter((x) => x.live).map((x) => x.topic));
  }
  #row(room: string, id: string, posts: Post[], old: TopicRow | null): { topic: TopicRow; live: boolean } {
    const { archive, me, now, heads } = this.#o, { kind } = archive.rooms.get(room)!.room;
    const rule = readTopic(posts, { me, kind, now: now(), names: this.names, subject: heads().subject }), { reading, asked } = old ? keep(old, rule, posts) : { reading: rule, asked: null };
    const topic: TopicRow = {
      ...reading, id, room, first: posts[0]!.at, last: posts.at(-1)!.at, count: posts.length, choice: old?.choice ?? {}, asked,
      tags: { me: posts.some((p) => p.mentions.includes(me)), all: posts.some((p) => p.mentions.includes('all')), dm: kind === 'dm' },
    };
    return { topic, live: this.#live(topic) };
  }
  #live(t: TopicRow) {
    const { archive, now, from } = this.#o;
    return t.last >= archive.start!.floor && (t.choice.state === 'followed' || isLive(t, now(), from()));
  }
  /** Gün değişince: biten toplantılar ve eskiyen gelişmeler özetten çıkar, aramada kalır. */
  sweep() {
    const old = [...this.#o.archive.live.values()].filter((t) => !this.#live(t));
    this.#o.archive.saveTopics(old.map((topic) => ({ topic, live: false })));
    if (old.length) this.#o.onChange([]);
  }
  /** Projeler, etiketleri ya da okuma kuralları değişti: özetteki konular arşivdeki metinden yeniden okunur. */
  reread() {
    this.#refresh([...this.#o.archive.live.values()].map(({ room, id }) => ({ room, id })));
  }
  /** Bir bölümü temizlenen konuşmalar kalan mesajlarıyla yeniden okunur. */
  renew(list: readonly { room: string; id: string }[]) {
    this.#refresh(list);
  }
  choose(room: string, id: string, patch: Partial<TopicChoice> & { drop?: (keyof TopicChoice)[] }): TopicRow | null {
    const old = this.#o.archive.topic(room, id);
    if (!old) return null;
    const { drop = [], ...rest } = patch, choice = { ...old.choice, ...rest };
    for (const k of drop) delete choice[k];
    if (rest.state) Object.assign(choice, { at: this.#o.now(), sign: old.sign });
    const topic = { ...old, choice };
    this.#o.archive.saveTopics([{ topic, live: this.#live(topic) }]);
    this.#o.onChange([topic]);
    return topic;
  }
  /** Modelin doğrulanmış yanıtı. Bu arada konuşma ilerlediyse kullanılmaz. */
  settle(room: string, id: string, version: string, reading: Reading | null, asked: string): boolean {
    const old = this.#o.archive.topic(room, id);
    if (!old || old.version !== version) return false;
    const topic = { ...old, ...reading, version, sign: old.sign, asked };
    this.#o.archive.saveTopics([{ topic, live: this.#live(topic) }]);
    this.#o.onChange([topic]);
    return true;
  }
}
/** Yeni mesaj gelince modelin bulduğu adlar kaybolmaz. Teşekkür ve emoji hiçbir şeyi değiştirmez, modele de sorulmaz. */
function keep(old: TopicRow, rule: Reading, posts: readonly Post[]): { reading: Reading; asked: string | null } {
  if (old.version === rule.version) return { reading: old.by === 'ai' ? { actions: old.actions, version: old.version, sign: rule.sign, mine: rule.mine, subject: rule.subject ?? aiSubject(old), by: 'ai' } : rule, asked: old.asked };
  const added = posts.filter((p) => p.at > old.last), noise = added.length > 0 && old.count + added.length === posts.length && old.sign === rule.sign && added.every((p) => !p.files.length && !p.mentions.length && NOISE.test(fold(p.text)));
  if (noise) return { reading: old.by === 'ai' ? { ...rule, actions: old.actions, subject: rule.subject ?? aiSubject(old), by: 'ai' } : rule, asked: old.asked?.replace(old.version, rule.version) ?? null };
  if (old.by === 'rule') return { reading: { ...rule, subject: rule.subject ?? aiSubject(old) }, asked: old.asked };
  const ids = new Set(posts.map((p) => p.id)), same = old.sign === rule.sign;
  const actions = rule.actions.map((a): Action => { const o = old.actions.find((x) => x.id === a.id); return o ? { ...a, title: o.title, summary: same ? o.summary : a.summary } : a; });
  // Yalnız modelin bulduğu iş, dayanağı durdukça yeniden sorulana kadar kalır.
  const alone = old.actions.filter((o) => /^task-(?!1$)/.test(o.id) && !actions.some((a) => a.id === o.id) && o.sources.every((x) => ids.has(x)));
  return { reading: { ...rule, actions: [...actions, ...alone], subject: rule.subject ?? aiSubject(old), by: 'ai' }, asked: old.asked };
}
const aiSubject = (t: Pick<TopicRow, 'subject'>) => (t.subject?.startsWith('n:') ? t.subject : null);
