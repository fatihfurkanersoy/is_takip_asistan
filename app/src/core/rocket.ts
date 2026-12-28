// Rocket.Chat mesajı: bağlantısının okunması ve sunucudan gelen yanıtın süzülmesi.
import { row, str } from './chat/message.ts';
import { dayAt, type Day } from './dates.ts';
import { Draft, type Change, type Id, type Message, type State } from './model.ts';
import { cleanLines, webUrl } from './text.ts';

/** Kopyalanan mesaj bağlantısı: sunucunun adresi, mesajın kimliği ve özel mesaj olup olmadığı. */
export interface MessageLink { url: string; id: string; href: string; direct: boolean }
/** Mesajdan alınanlar. Günü anlaşılmayan mesajın günü boştur. */
export interface ChatMessage { text: string; author: string; day: Day | null }

export const MESSAGE_MAX = 5000;
/** Odaların ve hesap sayfalarının yolu. Bundan öncesi sunucunun kendisidir. */
const ROOM = /\/(?:channel|group|direct)\//, PAGE = /\/(?:channel|group|direct|home|directory|account|admin|login)(?:\/|$)/;

const before = (u: URL, page: RegExp) => u.origin + u.pathname.slice(0, u.pathname.search(page));

export function messageLink(text: string): MessageLink | null {
  const href = text.trim(), u = /\s/.test(href) ? null : webUrl(href), id = u?.searchParams.get('msg') ?? '';
  return u && ROOM.test(u.pathname) && /^[\w.-]{5,100}$/.test(id) ? { url: before(u, ROOM), id, href, direct: ROOM.exec(u.pathname)![0] === '/direct/' } : null;
}
/** Bağlantının oda yolu. Özel mesaj ile aynı adlı kanal ayrı kalır. */
export function roomPath(ref: string): string | null {
  const path = webUrl(ref)?.pathname ?? '', part = ROOM.exec(path);
  if (!part) return null;
  const name = path.slice(part.index + part[0].length).split('/')[0];
  if (!name) return null;
  try { return part[0] + decodeURIComponent(name); } catch { return null; }
}
/** Yapıştırılandan mesaj bağlantısını ayırır. Bağlantı yoksa hepsi metindir. */
export function splitMessage(typed: string): { text: string; ref: string | null } {
  const ref = typed.match(/https?:\/\/\S+/gi)?.find(messageLink) ?? null;
  return { text: (ref ? typed.replace(ref, '') : typed).trim(), ref };
}
/** Sunucunun adresi. Oda, hesap ya da mesaj sayfasından da kopyalanmış olabilir. */
export function serverUrl(text: string): string | null {
  const typed = text.trim(), u = typed ? webUrl(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`) : null;
  return u && (PAGE.test(u.pathname) ? before(u, PAGE) : u.origin + u.pathname.replace(/\/+$/, ''));
}
export const messageName = (m: Pick<Message, 'text'>) => m.text || 'Rocket.Chat mesajı';

/** Sunucunun yanıtı güvenilmeyen veridir: yalnız beklenen alanlar alınır. Silinmiş ve şifreli mesajda boş döner. */
export function toMessage(reply: unknown): ChatMessage | null {
  const m = row(row(reply).message), u = row(m.u), first = row(Array.isArray(m.attachments) ? m.attachments[0] : null);
  if (m.t === 'rm' || m.t === 'e2e') return null;
  // Alıntılanan mesaj, metnin başına görünmeyen bir bağlantı olarak girer.
  const own = cleanLines(str(m.msg).replace(/\[ ?\]\([^)\s]*\)/g, ''));
  const text = own || str(first.description) || str(first.title) || str(first.text) || str(row(m.file).name), at = Date.parse(str(m.ts));
  return text ? { text: text.slice(0, MESSAGE_MAX), author: (str(m.alias) || str(u.name) || str(u.username)).slice(0, 60), day: Number.isNaN(at) ? null : dayAt(at) } : null;
}

/** Metni daha okunmamış mesajlar. Anahtar yalnız kendi sunucusuna gider, öteki sunucuların mesajları sayılmaz. */
export const unread = (s: State, url: string): { id: Id; msgId: string }[] =>
  Object.values(s.messages).flatMap((m) => {
    const link = m.text ? null : messageLink(m.ref ?? '');
    return link?.url === url ? [{ id: m.id, msgId: link.id }] : [];
  });
/** En son saklanan mesajın sunucusu. Bağlanırken adres yeniden sorulmasın. */
export const knownServer = (s: State): string =>
  Object.values(s.messages).sort((a, b) => b.createdAt - a.createdAt).map((m) => messageLink(m.ref ?? '')?.url).find(Boolean) ?? '';
/** Chat’te aranabilen kopyalar: yalnız bu hesabın okudukları. Kaynağı bilinmeyen kayıt saklandığı projede kalır. */
export const readBy = (s: State, { url, user, dms }: { url: string; user: Id; dms: boolean }): { m: Message; msgId: string }[] =>
  Object.values(s.messages).flatMap((m) => {
    const link = m.reader === user && m.text ? messageLink(m.ref ?? '') : null;
    return link?.url === url && (dms || !link.direct) ? [{ m, msgId: link.id }] : [];
  });
export function fillMessage(s: State, id: Id, { text, author, day }: ChatMessage, reader: Id): Change[] {
  const d = new Draft(s), m = d.get('messages', id);
  if (m && !m.text) d.patch('messages', id, { text, author, day: day ?? m.day, reader });
  return d.changes();
}
