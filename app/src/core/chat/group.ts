// Mesajların konuşmalara ayrılması. Önce gerçek yorum bağı, sonra açık alıntı, ortak iş/araç/dosya numarası ve zaman yakınlığı. Yalnız aynı odanın içinde.
import { fold } from '../text.ts';
import type { Post } from './types.ts';

const MINUTE = 60_000, NEAR = 3 * 24 * 60 * MINUTE;
/** Bağ kurmaya yeten kodlar: iş, araç, sinyal ve arıza numarası. Sürüm numarası tek başına yetmez, aynı sürüm başka işlerde de geçer. */
const CODE = /#\d{1,7}\b|\b0x[0-9a-f]{2,8}\b|\b[a-z]{1,6}-\d{1,6}\b|\b[pbcu]\d{4}\b/gu;
export const codesOf = (p: Pick<Post, 'text' | 'files'>) => new Set(fold(p.text).match(CODE) ?? []);
/** “filo_v2.pdf” ile “filo_v1.pdf” aynı dosyanın sürümleridir. */
export function fileParts(name: string): { stem: string; version: number | null; ext: string } {
  const f = fold(name), dot = f.lastIndexOf('.'), base = dot > 0 ? f.slice(0, dot) : f, m = /[ _.-]*(?:v|rev|r|surum)[ _.-]?(\d+(?:\.\d+)*)$|[ _-]*\((\d+)\)$/.exec(base);
  return { stem: (m ? base.slice(0, m.index) : base).replace(/[\s_.-]+/g, ' ').trim(), version: m ? Number((m[1] ?? m[2])!.split('.').reduce((sum, x, i) => String(Number(sum) + Number(x) / 1000 ** i))) : null, ext: dot > 0 ? f.slice(dot + 1) : '' };
}

interface Talk { id: string; last: Post; codes: Set<string>; stems: Set<string>; threaded: boolean }

/**
 * Mesaj → konuşmasının ilk mesajı. `posts` aynı odanın, eskiden yeniye sıralı mesajlarıdır.
 * `known`, bu mesajlardan öncesine verilmiş konulardır: eski konuşma yeni mesajla ad değiştirmez.
 */
export function groupPosts(posts: readonly Post[], known: ReadonlyMap<string, string> = new Map()): Map<string, string> {
  const topic = new Map<string, string>(), talks = new Map<string, Talk>(), roots = new Set(posts.map((p) => p.root).filter((x) => x !== null)), order: Talk[] = [];
  const meet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => [...a].some((x) => b.has(x));
  for (const p of posts) {
    const codes = codesOf(p), stems = new Set(p.files.map((f) => fileParts(f.name).stem).filter((x) => x.length > 2));
    let id = known.get(p.id) ?? null;
    if (!id && p.root) id = topic.get(p.root) ?? known.get(p.root) ?? p.root;
    if (!id) id = p.quotes.map((q) => topic.get(q) ?? known.get(q)).find(Boolean) ?? null;
    if (!id && !roots.has(p.id) && !p.locked) {
      const open = order.filter((t) => p.at - t.last.at < NEAR).slice(-5).reverse(), latest = open[0], gap = latest ? p.at - latest.last.at : Infinity;
      const same = open.find((t) => meet(codes, t.codes) || meet(stems, t.stems));
      const follows = latest && !latest.threaded && !latest.last.locked && (gap <= 5 * MINUTE && latest.last.from === p.from || gap <= 10 * MINUTE && (p.mentions.includes(latest.last.from) || latest.last.mentions.includes(p.from)));
      id = same?.id ?? (follows ? latest.id : null);
    }
    id ??= p.id;
    topic.set(p.id, id);
    let t = talks.get(id);
    if (!t) talks.set(id, (t = { id, last: p, codes: new Set(), stems: new Set(), threaded: false }));
    t.threaded ||= p.root !== null || roots.has(p.id);
    t.last = p;
    for (const x of codes) t.codes.add(x);
    for (const x of stems) t.stems.add(x);
    const at = order.indexOf(t);
    if (at >= 0) order.splice(at, 1);
    order.push(t);
  }
  return topic;
}
/** Özel konuşmada ana mesaj açılmadan arka arkaya yazılır. Araya yarım saat girmediyse aynı konudur. */
export function groupDirect(posts: readonly Post[], known: ReadonlyMap<string, string> = new Map()): Map<string, string> {
  const topic = groupPosts(posts, known), roots = new Set(posts.map((p) => p.root).filter((x) => x !== null));
  let last: Post | null = null;
  for (const p of posts) {
    const alone = topic.get(p.id) === p.id && !p.root && !roots.has(p.id) && !known.has(p.id) && !p.quotes.length;
    if (alone && last && !last.root && !roots.has(last.id) && p.at - last.at <= 30 * MINUTE) {
      const id = topic.get(last.id)!;
      for (const [k, v] of topic) if (v === p.id) topic.set(k, id);
    }
    last = p;
  }
  return topic;
}
