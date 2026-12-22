// Projenin ekipçe kullanılan wiki’si. Yalnız sayfaların adı okunur, içerik tarayıcıda ya da Obsidian’da açılır.
import { clean } from './text.ts';

export interface WikiPage { title: string; url: string }
/** `page`, bağlanan adresin gösterdiği sayfa ya da klasördür. */
export interface WikiPlace { scope: 'projects' | 'groups'; path: string; page: string }
/** GitLab’ın verdiği sayfa. `slug` klasörüyle birlikte adresteki adıdır. */
export interface RawPage { slug: string; title: string }

/** Yapıştırılan adresi açılabilir hâle getirir. GitLab’ın kopyalama adresi (.wiki.git) sayfanınkine çevrilir. */
export function wikiAddress(text: string): string | null {
  let typed = clean(text, 500);
  const clone = /^(?:(https?):\/\/([^/]+)\/|ssh:\/\/git@([^/:]+)(?::\d+)?\/|git@([^/:]+):)(.+?)\.wiki\.git$/i.exec(typed);
  if (clone) typed = `${clone[1] ?? 'https'}://${clone[2] ?? clone[3] ?? clone[4]}/${clone[5]}/-/wikis/home`;
  const url = URL.parse(typed.includes('://') ? typed : `https://${typed}`);
  if (!url || !['http:', 'https:', 'obsidian:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
  return url.href;
}

const decode = (part: string) => {
  try { return decodeURIComponent(part); } catch { return part; }
};
/** Adres bağlı GitLab’daki hangi wiki? Başka bir yerdeyse null. */
export function wikiPlace(address: string, server: string): WikiPlace | null {
  if (!address.startsWith(`${server}/`)) return null;
  const path = address.slice(server.length + 1).split(/[?#]/)[0]!.split('/').map(decode).join('/');
  // Eski GitLab adreslerinde “/-” bulunmaz.
  const mark = path.includes('/-/wikis') ? '/-/wikis' : '/wikis', at = path.indexOf(mark);
  const owner = (at < 0 ? path : path.slice(0, at)).split('/-/')[0]!.replace(/\/+$/, '');
  const page = at < 0 ? '' : path.slice(at + mark.length).replace(/^\/+|\/+$/g, '');
  if (owner.startsWith('groups/')) return { scope: 'groups', path: owner.slice(7), page };
  return owner.includes('/') ? { scope: 'projects', path: owner, page } : null;
}

const parent = (slug: string) => slug.split('/').slice(0, -1).join('/');
/** Sayfaların okunur adı ve adresi. Wiki ortaksa yalnız bağlanan sayfanın klasörü listelenir. */
export function wikiPages(all: readonly RawPage[], { scope, path, page }: WikiPlace, server: string): WikiPage[] {
  const others = all.filter((x) => x.slug && x.slug !== page);
  const folder = [page, parent(page)].find((f) => f && others.some((x) => x.slug.startsWith(`${f}/`))) ?? '';
  const home = `${server}/${scope === 'groups' ? 'groups/' : ''}${path.split('/').map(encodeURIComponent).join('/')}/-/wikis/`;
  return others.filter((x) => !folder || x.slug.startsWith(`${folder}/`)).map((x) => {
    const parts = x.slug.slice(folder ? folder.length + 1 : 0).split('/'), last = parts.pop()!;
    const name = last.toLowerCase() === 'home' ? 'Ana sayfa' : x.title.split('/').at(-1)!.trim() || last;
    return { title: [...parts.map((p) => p.replaceAll('-', ' ')), name].join(' / '), url: home + x.slug.split('/').map(encodeURIComponent).join('/') };
  }).sort((a, b) => a.title.localeCompare(b.title, 'tr'));
}
