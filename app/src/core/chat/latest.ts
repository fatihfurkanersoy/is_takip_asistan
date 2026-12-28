// Paylaşılan dosya sürümlerinden geçerli olanı. “Eski”, “geçersiz” ve “kullanmayın” hangi dosya için söylendiyse yalnız ona sayılır.
import { fold } from '../text.ts';
import { AP, E, isDenied, W } from '../turkish.ts';
import { fileParts } from './group.ts';
import type { Post } from './types.ts';
import { statements } from './verdict.ts';

const NOUN = '(?:kopya|surum|hal|dosya|versiyon|rapor|tablo|liste|taslak|cizim|sunum|belge|dokuman)', CALLED = `${NOUN}(?:s?[iu]|l[ae]r[iu]?)?(?:ydi|ydu|[dt][iu]r|[dt][iu]|m[iu]s)?`;
/** Mesajın kendi dosyasını gösteren söz. */
const THIS = new RegExp(`${W}(?:bu(?:nu|dur|ydu)?${E}|(?:ekteki|asagidaki|bendeki)\\p{L}*)`, 'u');
/** Başka bir dosyayı gösteren söz: “öncekini”, “eskisi”, “eski sürümü sil”. */
const OTHER = new RegExp(`${W}(?:(?:onceki|evvelki|eskiler|diger|oteki|oburu|gecenki|dunku)\\p{L}*|eskisi(?:n\\p{L}*|(?= (?!bu${E}|budur|ekte)))|eski ${NOUN}\\p{L}* (?!bu${E}|budur|ekte))`, 'u');
const END = `(?= *[.!…]*$| (?:bu(?:dur|ydu)?|ekte(?:dir)?|olarak|olmus|oldu|edildi|ettim|ettik)${E})`, ALONE = '^(?:(?:lutfen|artik|sakin|simdilik|henuz|kesinlikle|maalesef|ama|ve|cunku) )*';
const OUTDATED = [
  new RegExp(`${W}(?:(?:eski|yanlis) ${CALLED}|eskisi)${END}`, 'u'),
  new RegExp(`(?:${THIS.source}|${ALONE})(?: ?${NOUN}\\p{L}*)?(?: (?:artik|cok|biraz|zaten))? ?(?:eski|gecersiz|yanlis|iptal)(?:dir|di|mis|ymis|ydi)?${END}`, 'u'),
  new RegExp(`(?:${THIS.source}|${ALONE})(?: ?${NOUN}\\p{L}*)? ?geri (?:cek|al)(?:[dt]|il|iyor|m[iu]s)\\p{L}*`, 'u'),
];
const NOT_CURRENT = new RegExp(`${W}(?:guncel|gecerli|dogru|son)(?: ${NOUN}\\p{L}*)? degil`, 'u');
/** “Kullanmayın” ve “dikkate almayın” yalnızsa ya da dosyayı gösteriyorsa onun içindir, “asansörü kullanmayın” değildir. */
const UNUSED = new RegExp(`(?:${THIS.source}(?: ${NOUN}\\p{L}*)?(?: \\p{L}+)?|${ALONE}(?:${NOUN}\\p{L}*)?) ?(?:kullan(?:il)?|(?:dikkate|baz|esas) al(?:in)?)m[ae](?:y[iu]n|y[ae]l[iu]m|s[iu]n)?\\p{L}{0,3}${E}`, 'u');
const CURRENT = new RegExp(`${W}(?:(?:yenisi|dogrusu|guncel\\p{L}*|(?:yeni|son|dogru|duzeltil\\p{L}*|guncellen\\p{L}*|revize)(?: \\p{L}+)?|${NOUN}\\p{L}* (?:yeni|son|guncel) hali)(?: ${NOUN}\\p{L}*)? (?:bu(?:dur)?|ekte(?:dir)?|burada|asagida)|bu(?:nu)?(?: ${NOUN}\\p{L}*)?(?: \\p{L}+)? (?:kullan|baz al|esas al|gecerli|guncel|dogru)\\p{L}*)${E}`, 'u');
const NOT_THIS = new RegExp(`${CURRENT.source} degil`, 'u');
const FIXED = new RegExp(`${W}(?:duzelt|guncelle|degistir|yenile|revize e|baz al|yenisi|son hal)\\p{L}*`, 'u'), LATER = /(?:[ae]c[ae][kg]\p{L}*|\p{L}{2}[aeiu]r[iu][mz])(?=[^\p{L}]*$)/u;

const VERSION = new RegExp(`${W}(?:v|rev|surum|versiyon)[ ._-]?(\\d+(?:\\.\\d+)*)|${W}(\\d+)\\. ?(?:surum|versiyon)`, 'gu'), CASED = new RegExp(`(?:${VERSION.source})(?:${AP}\\p{L}{1,3}${E})?`, 'gu');
const versionsIn = (c: string) => [...c.matchAll(VERSION)].map((m) => fileParts(`a_v${m[1] ?? m[2]}`).version);
type Versions = ReadonlySet<number | null>;
/** Yargı, sürümü `version` olan dosya için ne söylüyor? Eskiyse eksi, geçerliyse artı. Dosyayı açıkça gösteren söz 2, öbürü 1 sayılır. `known` aynı dosyanın bilinen sürümleridir. */
function standing(c: string, version: number | null, known: Versions): number {
  // “v2 yerine v1’i kullanın”: yargı, en son adı geçen sürümündür.
  const named = versionsIn(c), last = [...c.matchAll(CASED)].at(-1)?.index ?? 0, text = (named.length > 1 ? c.slice(last) : c).replace(CASED, 'bu');
  const sure = THIS.test(text) ? 2 : 1, denied = isDenied(text);
  // “v1’i kullanın” ancak v1 bu dosyanın bir sürümüyse onu eskitir. “v3.8’i kullanın” yazılımın sürümü de olabilir.
  if (named.length && named.at(-1) !== version) return !denied && known.has(named.at(-1)!) && CURRENT.test(text) ? -1 : 0;
  if (UNUSED.test(text) || NOT_CURRENT.test(text) || NOT_THIS.test(text)) return OTHER.test(text) ? 0 : -sure;
  if (denied || LATER.test(text)) return 0;
  if (CURRENT.test(text)) return 2;
  if (!OTHER.test(text) && OUTDATED.some((rx) => rx.test(text))) return -sure;
  return FIXED.test(text) ? 1 : 0;
}
function standingOf(p: Post, version: number | null, known: Versions): number {
  const all = statements(fold(p.text)).map((c) => standing(c, version, known)), low = Math.min(0, ...all), high = Math.max(0, ...all);
  return -low >= high && low < 0 ? low : high;
}

export interface Best { post: Post; file: string; why: Post }
/** Bulunan dosyalardan geçerli görünen sürüm. Sonradan yeniden paylaşılan eski kopya seçilmez. `talk` mesajın konuşmasıdır, gerekçe oradan gelir. */
export function bestVersion(hits: readonly Post[], talk: (p: Post) => readonly Post[]): Best | null {
  const files = hits.flatMap((post) => post.files.map((f) => ({ post, name: f.name, ...fileParts(f.name) }))), versions = new Map<string, Set<number | null>>(), knownOf = (x: { stem: string; ext: string }) => versions.get(`${x.stem}.${x.ext}`)!;
  for (const x of files) versions.set(`${x.stem}.${x.ext}`, (versions.get(`${x.stem}.${x.ext}`) ?? new Set()).add(x.version));
  const all = files.filter((x) => standingOf(x.post, x.version, knownOf(x)) >= 0);
  if (!all.length) return null;
  // En son konuşulan rapor: farklı raporların sürüm numaraları karşılaştırılmaz.
  const newest = all.reduce((a, b) => (b.post.at > a.post.at ? b : a));
  const known = knownOf(newest);
  let same = all.filter((x) => x.stem === newest.stem && x.ext === newest.ext);
  while (same.length) {
    const best = same.reduce((a, b) => ((b.version ?? -1) - (a.version ?? -1) || b.post.at - a.post.at) > 0 ? b : a), after = talk(best.post).filter((p) => p.at >= best.post.at);
    // “v2 geçersiz, v1’i kullanın”: dosyadan sonra, sürümü adıyla söylenerek.
    const dropped = best.version !== null && after.some((p) => p !== best.post && statements(fold(p.text)).some((c) => versionsIn(c).includes(best.version) && standing(c, best.version, known) < 0));
    if (!dropped) return { post: best.post, file: best.name, why: [best.post, ...after.filter((p) => p.at - best.post.at < 86_400_000 && p.from === best.post.from)].find((p) => standingOf(p, best.version, known) > 0) ?? best.post };
    same = same.filter((x) => x.version !== best.version);
  }
  return null;
}
