// Sunucudan gelen mesajın, odanın ve kişinin süzülmesi. Yanıt güvenilmeyen veridir: yalnız beklenen alanlar alınır, kalanı atılır.
import { clean, cleanLines } from '../text.ts';
import type { Person, Post, PostFile, Room, RoomKind } from './types.ts';

export const TEXT_MAX = 20_000;
type Row = Record<string, unknown>;
export const row = (x: unknown): Row => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Row) : {});
export const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
export const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
const id = (x: unknown) => (typeof x === 'string' && /^[\w.:-]{1,120}$/.test(x) ? x : '');
/** Sunucu zamanı ISO metin olarak verir. Eski sürümler `{ $date }` de gönderebiliyor. */
export function time(x: unknown): number | null {
  const at = typeof x === 'number' ? x : typeof x === 'string' ? Date.parse(x) : typeof row(x).$date === 'number' ? (row(x).$date as number) : NaN;
  return Number.isFinite(at) && at > 0 ? at : null;
}

/** Kod, alıntı ve bağlantı içindeki @ işareti etiket değildir. */
const spoken = (text: string) => text.replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`|^\s*>.*$|https?:\/\/\S+/gm, ' ');
/** Yapılandırılmış alan yoksa metindeki etiketler. E-posta ve benzer kullanıcı adları karışmaz. */
export const taggedIn = (text: string) => [...spoken(text).matchAll(/(?<![\p{L}\p{N}._@+-])@([\p{L}\p{N}](?:[\p{L}\p{N}._-]*[\p{L}\p{N}])?)/gu)].map((m) => m[1]!);

const IMAGE = /^image\/(?:png|jpe?g|gif|webp|bmp)$/, IMAGE_NAME = /\.(?:png|jpe?g|gif|webp|bmp)$/i;
export const isImage = (f: Pick<PostFile, 'type' | 'name'>) => (f.type ? IMAGE.test(f.type) : IMAGE_NAME.test(f.name));
/** Yalnız sunucunun kendi dosya yolu. Sorgu bölümünde geçici imza olabilir, atılır. */
export function filePath(link: string): string | null {
  const path = link.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0]!, m = /\/file-upload\/[\w.-]+\/[^/]+$/.exec(path);
  return m ? m[0] : null;
}
function filesOf(m: Row): PostFile[] {
  const out: PostFile[] = [], seen = new Set<string>();
  const cards = list(m.attachments).map(row);
  const linkOf = (key: string, name: string) => {
    const links = cards.flatMap((c) => [str(c.title_link), str(c.image_url), str(c.video_url), str(c.audio_url)]).map(filePath).filter((x) => x !== null);
    return links.find((x) => key && x.includes(`/${key}/`)) ?? links.find((x) => decode(x).endsWith(`/${name}`)) ?? null;
  };
  // Küçük resim ayrı bir dosya olarak gelir, özgünü sayılır.
  for (const f of (list(m.files).length ? list(m.files) : [m.file]).map(row)) {
    const name = clean(str(f.name), 200), key = id(f._id);
    if (!name || /^thumb-/.test(name) || seen.has(key || name)) continue;
    seen.add(key || name);
    out.push({ id: key || null, name, type: str(f.type).toLowerCase().slice(0, 80), size: typeof f.size === 'number' ? f.size : null, path: linkOf(key, name) });
  }
  for (const c of cards) {
    const path = [str(c.title_link), str(c.image_url)].map(filePath).find(Boolean), name = clean(str(c.title) || (path ? decode(path.split('/').at(-1)!) : ''), 200);
    if (!path || !name || out.some((f) => f.path === path || f.name === name)) continue;
    out.push({ id: path.split('/')[2] ?? null, name, type: str(c.image_type).toLowerCase(), size: typeof c.image_size === 'number' ? c.image_size : null, path });
  }
  return out.slice(0, 20);
}
const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
const MARKED = /[?&]msg=([\w.-]{5,100})/;

export interface Read { post: Post; person: Person | null }
/** `gone`: sunucu mesajın yerinde silindi yazısı gösteriyor. Oda hareketleri gibi sistem satırları null döner. */
export function readPost(raw: unknown, username?: (name: string) => string | null): Read | { gone: string } | null {
  const m = row(raw), key = id(m._id), at = time(m.ts), u = row(m.u), from = id(u._id), type = str(m.t);
  if (!key) return null;
  if (type === 'rm') return { gone: key };
  if (!at || !from || (type && !['e2e', 'discussion-created'].includes(type))) return null;
  const locked = type === 'e2e', typed = str(m.msg), cards = list(m.attachments).map(row);
  const quotes = [...new Set([...typed.matchAll(/\[ ?\]\(([^)\s]*)\)/g)].map((x) => x[1]!).concat(cards.map((c) => str(c.message_link))).map((x) => MARKED.exec(x)?.[1]).filter((x) => x !== undefined))];
  // Alıntılanan mesaj metnin başına görünmeyen bir bağlantı olarak girer. Alıntının metni bu mesajın sözü sayılmaz.
  const own = cleanLines(typed.replace(/\[ ?\]\([^)\s]*\)/g, '')), extra = cards.filter((c) => !str(c.message_link));
  const words = own || cleanLines(extra.map((c) => str(c.description)).filter(Boolean).join('\n'));
  // Bot iletilerinde asıl metin kartın içindedir.
  const card = extra.filter((c) => !filePath(str(c.title_link)) && !filePath(str(c.image_url))).map((c) => [str(c.title), str(c.text)].filter(Boolean).join('\n')).filter(Boolean).join('\n');
  const text = locked ? '' : cleanLines([words, card].filter(Boolean).join('\n')).slice(0, TEXT_MAX);
  const mentions = Array.isArray(m.mentions)
    ? list(m.mentions).map((x) => id(row(x)._id)).filter(Boolean)
    : taggedIn(typed).map((name) => (['all', 'here'].includes(name) ? name : (username?.(name) ?? ''))).filter(Boolean);
  const files = locked ? [] : filesOf(m);
  if (!text && !files.length && !quotes.length && !locked) return null;
  return {
    post: {
      id: key, room: id(m.rid), at, edited: Math.max(at, time(m._updatedAt) ?? 0, time(m.editedAt) ?? 0), root: id(m.tmid) || null, from, text,
      mentions: [...new Set(mentions)], files, quotes, ...(locked && { locked }),
    },
    person: personOf({ ...u, name: str(m.alias) || u.name }),
  };
}
export function personOf(raw: unknown): Person | null {
  const u = row(raw), key = id(u._id), username = clean(str(u.username), 80), name = clean(str(u.name) || username, 80);
  return key && name ? { id: key, name, username } : null;
}

const KINDS: Record<string, RoomKind> = { c: 'channel', p: 'group', d: 'dm' };
/** Üyelik kaydı ile odanın kendisi birlikte bir konuşmadır. Müşteri görüşmesi gibi öbür türler alınmaz. */
export interface Member {
  room: Room; me: string;
  /** Üyeliğin ve odanın son hareketi. Yalnız sıra ve değişiklik sinyalidir. */
  moved: number;
  /** Beni doğrudan etiketleyen okunmamış mesaj var. Yalnız öncelik verir. */
  signal: boolean;
  /** Okunmamış yorumu olan ana mesajlar. */
  threads: string[];
}
export function readMember(sub: unknown, room: unknown, me: string): Member | null {
  const s = row(sub), r = row(room), key = id(s.rid) || id(r._id), kind = KINDS[str(s.t) || str(r.t)];
  if (!key || !kind || s.archived === true) return null;
  const people = [...new Set(list(r.uids).map(id).filter((x) => x && x !== me))];
  const plain = str(s.fname) || str(r.fname) || str(s.name) || str(r.name), names = list(r.usernames).map(str).filter(Boolean);
  const name = clean(kind === 'dm' ? plain || names.join(', ') : str(s.name) || str(r.name) || plain, 120) || (kind === 'dm' ? 'Özel konuşma' : 'Adsız kanal');
  return {
    // Tartışma odasının kısa adı anlamsız bir koddur, görünen adı kullanılır.
    room: { id: key, kind, name: (r.prid || s.prid) && plain ? clean(plain, 120) : name, people }, me,
    moved: Math.max(time(r.lm) ?? 0, time(row(r.lastMessage).ts) ?? 0, time(r._updatedAt) ?? 0),
    signal: Number(s.userMentions) > 0 || (kind === 'dm' && Number(s.unread) > 0),
    threads: [...list(s.tunread), ...list(s.tunreadUser)].map(id).filter(Boolean),
  };
}
const LINK = /https?:\/\/[^\s<>"“”]+[^\s<>"“”.,;:!?)\]}'’]/g, TAG = /(?<![\p{L}\p{N}._@+-])@[\p{L}\p{N}](?:[\p{L}\p{N}._-]*[\p{L}\p{N}])?/gu;
export interface Piece { text: string; kind: 'plain' | 'tag' | 'link' | 'mark' }
/** Mesajın ekrandaki parçaları: etiketler, adresler ve aramada bulunan yerler. Biçim işaretleri çözülmez, metin olduğu gibi görünür. */
export function piecesOf(text: string, marks: readonly (readonly [from: number, to: number])[] = []): Piece[] {
  const spots = [...text.matchAll(LINK)].map((m) => ({ from: m.index, to: m.index + m[0].length, kind: 'link' as const }));
  const tags = [...text.matchAll(TAG)].map((m) => ({ from: m.index, to: m.index + m[0].length, kind: 'tag' as const })).filter((t) => !spots.some((s) => t.from < s.to && s.from < t.to));
  const all: { from: number; to: number; kind: Piece['kind'] }[] = [...spots, ...tags];
  for (const [from, to] of marks) if (!all.some((s) => from < s.to && s.from < to)) all.push({ from, to, kind: 'mark' });
  const out: Piece[] = [];
  let at = 0;
  for (const s of all.sort((x, y) => x.from - y.from)) {
    if (s.from > at) out.push({ text: text.slice(at, s.from), kind: 'plain' });
    out.push({ text: text.slice(s.from, s.to), kind: s.kind });
    at = s.to;
  }
  if (at < text.length) out.push({ text: text.slice(at), kind: 'plain' });
  return out;
}
export const roomLabel = (r: Pick<Room, 'kind' | 'name'>, alias?: string) => alias || (r.kind === 'dm' ? r.name : `#${r.name}`);
