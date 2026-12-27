// Yazılan çalışmaya hangi GitLab işinin uyduğunu yerelde arar. Ağa çıkmaz, kayıtlara dokunmaz.
// Aday göstermek ile seçmek ayrıdır: aday için yakınlık yeter, tek başına seçilen işte ürün ile yapılan iş birlikte geçer. Ortak etiket ya da genel sözcük yetmez (K31, A33).
import type { Pref } from './ai-memory.ts';
import { LIMITS } from './assist-limits.ts';
import type { Day } from './dates.ts';
import { splitTitle } from './gitlab.ts';
import type { Id, Project, WorkLink } from './model.ts';
import { clean, fold } from './text.ts';

/** İşin kullanıcıyla bağı: atanmış, `@` ile anılmış, bir görevine bağlı ya da hiçbiri. */
export type Tie = 'assigned' | 'mentioned' | 'linked' | 'team';
/** Açık olmayan işin durumu. Kapatılmış olmak, açıklamasında %100 yazması ve projenin tam açık listesinde artık görünmemesi aynı şey değildir. */
export type Done = 'closed' | 'finished' | 'gone';
export const DONE_NAMES: Record<Done, string> = { closed: 'Kapalı', finished: '%100 tamamlandı', gone: 'Son okumada yok' };
export interface PoolIssue {
  iid: number; title: string; link: WorkLink; labels: string[]; tie: Tie;
  /** Atananlar. */
  people: { username: string; name: string }[];
  /** Açıksa null (K33). Açık olmayan iş yeni göreve önerilmez, günlükte ve elle aramada durumuyla görünür. Yarım okumada görünmemek bir şey söylemez. */
  done: Done | null;
  /** İşin kendi son tarihi. Milestone tarihi onun yerine geçmez, yalnız o biliniyorsa null. */
  due: Day | null;
  /** GitLab’daki son değişiklik. Bilinmiyorsa sıfır. */
  at: number;
  /** Başlığının önündeki ada ya da etiketine göre kullanıcının projesi. */
  projectId: Id | null;
}

/** Adı ve durumu bilinmeyen, yalnız bağlantısı olan iş. */
export const bareIssue = ({ project, iid, url }: WorkLink, tie: Tie = 'team'): PoolIssue => ({ iid, title: '', link: { project, iid, url }, labels: [], tie, people: [], done: null, due: null, at: 0, projectId: null });

// Etiket grupları

export const GROUPS = ['S1', 'S2', 'S3'] as const;
export type Group = (typeof GROUPS)[number];
/** Üç grup birbirinden bağımsızdır, birini değiştirmek öbürlerini etkilemez. */
export type Labels = Record<Group, string | null>;
export const noLabels = (): Labels => ({ S1: null, S2: null, S3: null });
/** “S3::Yazılım”, “S3_Yazılım” ve “S3 - Yazılım” aynı gruptadır. */
const grouped = (label: string) => /^S([123])\s*(?:::?|[_\-/ ])\s*(\S.*)$/i.exec(label);
export const groupOf = (label: string): Group | null => {
  const n = grouped(label)?.[1];
  return n ? (`S${n}` as Group) : null;
};
/** Etiketin grubu yazılmadan okunan adı. */
export const labelName = (label: string) => (grouped(label)?.[2] ?? label).replaceAll('_', ' ').trim();
/** Projenin işlerinde geçen etiketler, gruplarına göre. Sık kullanılan önce gelir. */
export function groupLabels(issues: Pick<PoolIssue, 'labels'>[]): Record<Group, string[]> {
  const count = new Map<string, number>();
  for (const { labels } of issues) for (const l of new Set(labels)) if (groupOf(l)) count.set(l, (count.get(l) ?? 0) + 1);
  const all = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([l]) => l);
  return { S1: all.filter((l) => groupOf(l) === 'S1'), S2: all.filter((l) => groupOf(l) === 'S2'), S3: all.filter((l) => groupOf(l) === 'S3') };
}

// Metin

/** Eşdeğer metinler aynı kalır: boşluk, tek tip harf dizisi ve sondaki nokta. Büyük küçük harf ve Türkçe işaretler durur. */
export const normalText = (text: string) => clean(text.normalize('NFC')).replace(/[\s.,;:!?…]+$/u, '');
/** İki ad aynı mı diye bakılırken karşılaştırılan hâli: harf büyüklüğü, Türkçe harf ve sondaki noktalama sayılmaz. */
export const titleKey = (text: string) => fold(normalText(text));
/** Tek harf, sayı ve noktalama öneri aratmaz. */
export const isMeaningful = (text: string) => (normalText(text).match(/\p{L}/gu)?.length ?? 0) >= 3;

/** Metinde açıkça yazılan iş: “#142”, “ekip/isler#142” ya da işin adresi. `parseIssue` bunu bağlantıya çevirir. */
export function issueIn(text: string): string | null {
  const address = /(?:https?:\/\/)?[^\s<>"“”()]+\/-\/(?:issues|work_items)\/\d+/i.exec(text)?.[0];
  return address ?? /(?<![\p{L}\p{N}/#.-])(?:[\w.-]+(?:\/[\w.-]+)+)?#\d{1,9}(?![\p{L}\p{N}])/u.exec(text)?.[0] ?? null;
}

/** Öneri aranacak kadar yazılmış mı? “2 saat” ya da “dün sabah” hiçbir işi anlatmaz, tek başına “#142” yeter. */
export const isAskable = (text: string) => issueIn(text) !== null || (isMeaningful(text) && wordsOf(text).some((w) => !STOP.has(w.key)));

export interface Word { raw: string; key: string; code: boolean }
const PIECE = /[\p{L}\p{N}]+(?:[-_/.][\p{L}\p{N}]+)*/gu;
/** Yazıldığı gibi parçalar: “ECU’nun” ECU, “RS-485” tek parçadır. `joinedKey` aynı kodun başka yazılışını tanır: “rs485”. */
export const piecesOf = (text: string): string[] => text.normalize('NFC').replace(/(?<=[\p{L}\p{N}])['’]\p{L}+/gu, '').match(PIECE) ?? [];
export const joinedKey = (piece: string) => fold(piece.replace(/[-_/.]/g, ''));
/** Sözcükler. “ECU’nun” ECU’dur, “RS-485” tek koddur. Kısaltma ve rakamlı ad kod sayılır. */
export function wordsOf(text: string): Word[] {
  const pieces = piecesOf(text);
  // Tamamı büyük harfle yazılan metinde uzun sözcükler kısaltma değildir.
  const shouting = pieces.length > 1 && !pieces.some((p) => /\p{Ll}/u.test(p));
  const isCode = (s: string) => /\p{L}/u.test(s) && (/\p{N}/u.test(s) || (/^\p{Lu}{2,}$/u.test(s) && (!shouting || s.length <= 4)));
  const out: Word[] = [];
  const add = (raw: string) => {
    const code = isCode(raw), key = fold(raw);
    if (/\p{L}/u.test(raw) && (code || key.length > 2)) out.push({ raw, key, code });
  };
  for (const piece of pieces) {
    const parts = piece.split(/[-_/.]/), joined = parts.join('');
    if (parts.length > 1 && joined.length <= 12 && isCode(joined) && parts.some((p) => p.length < 4)) add(joined);
    else parts.forEach(add);
  }
  return out;
}

const STOP = new Set(fold(`ve ile için bir bu şu ama veya gibi daha çok her hem nasıl sonra önce kadar göre ara son ilk tek yeni eski tüm bazı diğer aynı başka üzerinde üzerine altında içinde hakkında
  ilgili olarak olan olanlar var yok bugün dün yarın sabah akşam gün günü hafta ay saat dakika ettim ettik etti edildi aldım aldık alındı verdim verdik verildi oldu yazdım yazdık yazıldı baktım baktık
  bakıldı geçtim geçtik girdim girdik katıldım katıldık yap bak ver gir geç katıl konuştum konuştuk görüştüm görüştük ocak şubat mart nisan mayıs haziran temmuz ağustos eylül ekim kasım aralık the and for with from not`).split(/\s+/));
/** İki işin aynı olduğunu göstermeyen sözcüklerin başları. */
const GENERIC = fold(`toplantı görüşme geliştir çalış kontrol test dene düzelt düzen hata sorun güncel incele iyileş proje görev issue rapor doküman belge yazılım donanım destek analiz araştır hazır tamam
  devam başla bitir bitti eklen ekled yapıl yaptı yapma oluştur uygula sağla kullan değiş takip plan haftalık günlük aylık sürüm versiyon sistem modül genel işler faaliyet`).split(/\s+/);
const isGeneric = ({ key }: Word) => STOP.has(key) || GENERIC.some((g) => key.startsWith(g));
/** Çalışmanın türü: her satır, aynı anlama gelen sözcüklerin başlarıdır. Tek başına hiçbir işi göstermez, bilinen ürünle birlikte anlamlıdır. */
const KINDS = [
  'toplantı topland görüşme görüştü görüşül konuştu', 'destek yardım', 'test dene kontrol doğrula', 'belge doküman rapor', 'hata sorun arıza düzelt', 'geliştir iyileş kodla', 'analiz araştır incele',
  'eğitim', 'kurulum kurdu montaj', 'bakım', 'planla', 'sunum',
].map((stems) => fold(stems).split(' '));
/** Türün sırası, tür söylemeyen sözcükte −1. */
const kindOf = ({ key }: Word) => KINDS.findIndex((stems) => stems.some((s) => key.startsWith(s)));

const SUFFIX = /^(?:[yns]?[iuae]|n?[iu]n|n?[dt][ae]n?|y?l[ae]|l[ae]r\w{0,8}|[yns]\w{1,3})?$/;
/** “ölç” → “ölçümü”, “tasarla” → “tasarımı”: yapılacak iş emir kipiyle, GitLab’daki başlık adıyla yazılır. */
const NOUN = /^[iu]m(?:[iu]|[iu]n[iu]?|l[ae]r\w{0,8})?$/, VERB = /^l[ae]$/;
const SOFT: Record<string, string> = { k: 'g', t: 'd', p: 'b' };
/** Ekleri saymadan aynı sözcük mü? “kaydı” ile “kayıt”, “ayarları” ile “ayarı” aynıdır, “mesai” ile “mesaj” değildir. */
export function sameWord(a: Word, b: Word): boolean {
  if (a.key === b.key) return true;
  if (a.key[0] !== b.key[0]) return false;
  const [s, l] = a.key.length <= b.key.length ? [a, b] : [b, a], short = s.key, long = l.key;
  if (l.code) return false;
  if (s.code) return long.startsWith(short) && SUFFIX.test(long.slice(short.length));
  let n = 0;
  while (n < short.length && short[n] === long[n]) n++;
  const tail = short.slice(n), end = long.slice(n), both = (x: RegExp, y: RegExp) => x.test(tail) && y.test(end);
  if (!tail) return n > 4 || SUFFIX.test(end) || NOUN.test(end);
  return n > 6 || (n > 5 && tail.length === 1) || (n > 3 && (both(SUFFIX, SUFFIX) || both(VERB, NOUN) || both(NOUN, VERB)))
    || (n > 2 && tail.length === 1 && SOFT[tail] === end[0] && SUFFIX.test(end.slice(1))) || dropped(short, long) || dropped(long, short);
}
/** “kayıt” → “kaydı”, “metin” → “metni”: ek gelince son hecenin ünlüsü düşer. */
function dropped(plain: string, other: string) {
  const [, head, end] = /^(\w+[^aeiou])[iu]([^aeiou])$/.exec(plain) ?? [];
  return !!head && head.length > 2 && [end!, SOFT[end!]].some((e) => e && other.startsWith(head + e) && /^[iu]/.test(other.slice(head.length + 1)));
}
/** Harf ekleme, silme, değiştirme ve yan yana iki harfin yer değiştirmesi. Uzun sözcüğün sonunda artan bölüm ek sayılır. */
function slips(short: string, long: string) {
  let before: number[] = [], last = Array.from({ length: long.length + 1 }, (_, k) => k);
  for (let i = 1; i <= short.length; i++) {
    const row = [i];
    for (let k = 1; k <= long.length; k++) {
      const swap = i > 1 && k > 1 && short[i - 1] === long[k - 2] && short[i - 2] === long[k - 1] ? before[k - 2]! + 1 : Infinity;
      row.push(Math.min(last[k]! + 1, row[k - 1]! + 1, last[k - 1]! + Number(short[i - 1] !== long[k - 1]), swap));
    }
    [before, last] = [last, row];
  }
  return Math.min(...last);
}
/** Bir iki harfi yanlış yazılmış aynı sözcük olabilir mi? Yalnız aday getirir. Kodda tek harf başka bir ürün demektir, orada aranmaz. */
export function isTypo(a: Word, b: Word): boolean {
  if (a.code || b.code || a.key[0] !== b.key[0]) return false;
  const [s, l] = a.key.length <= b.key.length ? [a.key, b.key] : [b.key, a.key];
  return s.length > 4 && !sameWord(a, b) && slips(s, l) <= (s.length > 8 ? 2 : 1);
}
const has = (words: Word[], w: Word) => words.some((x) => sameWord(x, w));
const inside = (part: Word[], words: Word[]) => part.every((w) => has(words, w));
/** Metnin konusunu söyleyen sözcükler, yinelenmeden. */
export function keywords(text: string): Word[] {
  const out: Word[] = [];
  for (const w of wordsOf(text)) if (!isGeneric(w) && !has(out, w)) out.push(w);
  return out;
}

// Sıralama

export interface Pool {
  /** Sunucu, proje ve hesap. Başka hesabın bilgisi karışmaz. */
  scope: string;
  issues: PoolIssue[];
  /** Projenin son okunduğu an. Yalnız kişisel işler biliniyorsa null. */
  at: number | null;
}
export interface Ranked {
  issue: PoolIssue; score: number;
  /** Başlığın, metinde de geçen bölümü. */
  cover: number;
  /** Yazım farkı da sayılınca örtüşen bölüm. Yalnız aday getirir. */
  reach: number;
  /** Başlığın ürün dışındaki sözcüklerinden metinde geçenlerin payı. Genel sözcükler de sayılır. */
  fit: number;
  /** Metnin konusundan bu işin karşıladığı pay. */
  told: number;
  /** Ürünü metinde geçiyor ya da formda seçili. */
  product: boolean;
  /** Metin ile başlık arasında genel olmayan bir bağ var. */
  near: boolean;
  /** Aynı bileşen ile aynı özel çalışma birlikte geçiyor. */
  strong: boolean;
  /** Bilinen ürünün aynı türden, başka konusu olmayan işi: “XXX proje toplantısı” ile “XXX | Toplantı&Destek”. */
  kin: boolean;
  /** Kullanıcı bu sözcükler için bu işi daha önce onaylamış. */
  known: boolean;
  /** Modele aday gösterilebilir. Tek başına seçilebileceği anlamına gelmez. */
  fits: boolean;
  /**
   * Metinle özel bir sözcüğü ortak olan, ama yerel kuralların tek başına aday saymadığı iş: uzun başlıklı ekip işi, kapanmış iş.
   * Yer kalırsa modele gider. Aynı iş olduğuna model karar verir, kendiliğinden hiç bağlanmaz.
   */
  akin: boolean;
  /** Adı geçen ürünün, konusu metinde başka sözcüklerle anlatılmış olabilecek işi. Ondan sonra yer kalırsa modele o da gider. */
  beside: boolean;
  /** Formda seçili projeden başka bir projenin işi. */
  elsewhere: boolean;
  /**
   * Seçimi kim yapabilir? 2: açıkça uyuyorsa modele sorulmadan da seçilir. 1: metinde tanınmayan bir kod var, ancak model de derse.
   * 0: yalnız kullanıcı; formda başka proje seçili, ürünün adı yarım, benzer bir kod yazılmış ya da ortak olan yalnız ürün veya tür.
   */
  trust: 0 | 1 | 2;
}
interface About {
  projects: readonly Project[]; projectId: Id | null; prefs: readonly Pref[];
  /** Günlükte açık olmayan işler de sıralanır. Yeni görev için hiç bakılmaz. */
  closed?: boolean;
}

const OWN: Record<Tie, boolean> = { assigned: true, mentioned: true, linked: true, team: false };
export const TIE_NAMES: Record<Tie, string> = { assigned: 'Sana atanmış', mentioned: 'Seni etiketliyor', linked: 'Görevine bağlı', team: 'Ekip işi' };
export const isOwn = (i: Pick<PoolIssue, 'tie'>) => OWN[i.tie];
/** Yerelde güçlü duran iş: modele gerek kalmadan da seçenek olur. */
export const isSolid = (r: Ranked) => r.strong || r.kin || r.known;
const stem = (w: Word) => w.key.slice(0, 5);

/** Ürün adının sözcükleri. Yalnız “Test” ya da “Toplantı” gibi genel sözcüklerden oluşan ad ürün sayılmaz. */
function nameWords(name: string): Word[] {
  const words = wordsOf(name).filter((w) => !STOP.has(w.key));
  return words.every(isGeneric) ? [] : words;
}
export const isProductName = (name: string) => nameWords(name).length > 0;
interface Title { whole: Word[]; topic: Word[]; product: Word[]; rest: Word[] }
/** Başlık bir kez ayrıştırılır: yazarken her aramada yüzlerce iş yeniden okunmaz. */
const titles = new WeakMap<PoolIssue, Title>();
function titleOf(issue: PoolIssue): Title {
  let t = titles.get(issue);
  if (!t) {
    const { prefix, rest } = splitTitle(issue.title), whole = wordsOf(issue.title), product = nameWords(prefix ?? '');
    titles.set(issue, (t = { whole, topic: keywords(issue.title), product, rest: product.length ? wordsOf(rest) : whole }));
  }
  return t;
}
/** Biten bir sözün olağan sonu: “çizdim”, “yapıldı”, “ölçme” ve daha uzun sözcüklerde “denemesi”, “hazırlığı”, “çizimi”. */
const FINISHED = /(?:[dt][iu](?:m|k|lar|ler)?|m[iu]s|yor(?:um|uz)?|m[ae]k?)$/, OWNED = /[a-z]{4}[iu]$/;
/**
 * Yazmak bitmiş mi görünüyor? `done`: son sözcük tamam. `likely`: belki tamam. `half`: bilinen bir sözcüğün başı. `gap`: ardından boşluk bırakılmış, yeni sözcük gelecek.
 * Kesin değildir, yalnız sormadan önce ne kadar bekleneceğini ayarlar.
 */
export function endingOf(text: string, issues: readonly PoolIssue[]): 'done' | 'likely' | 'half' | 'gap' | null {
  const last = /[\p{L}\p{N}]+$/u.exec(text)?.[0];
  if (!last) return /\s$/.test(text) ? 'gap' : 'done';
  const key = fold(last);
  let longer = false;
  for (const i of issues) for (const w of titleOf(i).whole) {
    if (w.key === key) return 'done';
    longer ||= w.key.startsWith(key);
  }
  return longer ? 'half' : key.length > 3 && FINISHED.test(key) ? 'done' : OWNED.test(key) ? 'likely' : null;
}

/** Tek harfi ayrılan iki kod: biri öbürünün yanlış yazılmışı da olabilir, başka bir ürün de. */
const alike = (a: string, b: string) => Math.abs(a.length - b.length) < 2 && slips(...(a.length < b.length ? [a, b] : [b, a]) as [string, string]) < 2;
interface Name { words: Word[]; projectId: Id | null }
/** Daha uzun bir adın içinde geçen ad ayrıca söylenmiş sayılmaz. */
const widest = (names: Name[]) => names.filter((n) => !names.some((m) => m.words.length > n.words.length && inside(n.words, m.words)));
/** Kullanıcının projeleri, onlara eşlediği adlar ve başlıkların önündeki adlar. */
function productsIn(pool: Pool, own: Name[]): Name[] {
  const all = [...own], seen = new Set<string>();
  for (const i of pool.issues) {
    const { product } = titleOf(i), key = product.map((w) => w.key).join(' ');
    if (key && !seen.has(key) && seen.add(key)) all.push({ words: product, projectId: i.projectId });
  }
  return all;
}

/**
 * İşler, metne en çok uyan önce. Metinle ortak yanı olmayanlar da sondadır. Denk iki işten açık olan önce gelir.
 * Metin bilinen başka bir ürünü adıyla söylüyorsa o iş hiç sıralanmaz: XYZ’nin toplantısı XYK’nin işine bağlanamaz.
 */
export function rank(text: string, pool: Pool, { projects, projectId, prefs, closed = false }: About): Ranked[] {
  const typed = wordsOf(text), topic = keywords(text), people = fold(text), open = pool.issues.filter((i) => !i.done), size = Math.max(1, open.length);
  const own = projects.flatMap((p): Name[] => [p.name, ...p.labels.map(labelName)].map((n) => ({ words: nameWords(n), projectId: p.id }))).filter((n) => n.words.length);
  const count = new Map<string, number>();
  for (const i of open) for (const s of new Set(titleOf(i).topic.map(stem))) count.set(s, (count.get(s) ?? 0) + 1);
  const often = (w: Word) => open.length >= 6 && (count.get(stem(w)) ?? 0) >= open.length * 0.3;
  const weight = (w: Word) => Math.min(2, Math.log2(1 + size / (count.get(stem(w)) ?? 1))) * (w.code ? 1.3 : 1);
  const isMet = (w: Word) => has(typed, w);

  // Metinde adı geçen ürünler. “Motor ECU” yazıldıysa “Motor” ayrıca söylenmiş sayılmaz.
  const said = widest(productsIn(pool, own).filter((n) => inside(n.words, typed)));
  const ofProduct = (w: Word) => said.some((n) => has(n.words, w)), free = typed.filter((w) => !ofProduct(w));
  const kinds = new Set(free.map(kindOf).filter((k) => k >= 0)), more = topic.some((w) => !ofProduct(w));
  // Bilinen hiçbir ürüne uymayan kısaltma, tanınmayan bir ürünün adı olabilir.
  const codes = free.filter((w) => w.code && /^\p{L}+$/u.test(w.raw));

  return (closed ? pool.issues : open).flatMap((issue): Ranked[] => {
    const { whole, topic: about, product: lead, rest } = titleOf(issue), mineToo = isOwn(issue);
    // Ürün: başlığın önündeki ad, kullanıcının bir projesi ya da başlıkların çoğunda geçen sözcük. Bileşeni söyler, yapılan işi söylemez.
    const known = [lead, ...own.filter((n) => n.projectId === issue.projectId).map((n) => n.words)].filter((n) => n.length);
    const names = known.length ? known : widest(own.filter((n) => n.words.every((w) => whole.some((x) => x.key === w.key)))).map((n) => n.words);
    const isProduct = (w: Word) => often(w) || names.some((n) => has(n, w));
    const spoken = said.some((n) => (n.projectId !== null && n.projectId === issue.projectId) || names.some((m) => m.length === n.words.length && inside(n.words, m)));
    const chosen = !said.length && projectId !== null && issue.projectId === projectId;
    /** Adın yalnız bir bölümü ya da yazım hatalısı yazılmış. */
    const part = !spoken && (said.some((n) => (n.projectId === null || issue.projectId === null) && names.some((m) => inside(n.words, m)))
      || (!said.length && names.some((m) => m.some((w) => !isGeneric(w) && isMet(w)) || m.every((w) => isMet(w) || typed.some((x) => isTypo(x, w))))));
    if (said.length && names.length && !spoken && !part && !said.some((n) => inside(n.words, rest))) return [];

    const product = spoken || chosen;
    let all = 0, met = 0, slip = 0, special = 0, slipped = 0, lost = 0, common = false;
    for (const w of about) {
      const same = isProduct(w), n = weight(w) * (same ? 0.5 : 1), found = isMet(w) || (same && product && names.some((m) => has(m, w)));
      // Kullanıcı kendi işini yazarken ürünü söylemeyebilir.
      if (found || !same || !mineToo) all += n;
      if (found) {
        met += n;
        if (!same) special++;
        else if (often(w)) common = true;
      } else if (!same && typed.some((x) => isTypo(x, w))) {
        slip += n;
        slipped++;
      } else if (!same && kindOf(w) < 0) lost++;
    }
    const cover = all ? met / all : 0, plain = whole.filter((w) => !STOP.has(w.key)), work = rest.filter((w) => !STOP.has(w.key) && !names.some((m) => has(m, w)));
    const fit = work.length ? work.filter(isMet).length / work.length : 0, kind = work.some((w) => kinds.has(kindOf(w)));
    const taught = prefs.some((p) => p.kind === 'issue' && p.iid === issue.iid && (p.terms.length > 1 || p.uses > 1 || p.pinned) && p.terms.every((t) => wordsOf(t).every(isMet)));
    const bound = product || common, kin = kind && !lost && !slipped && (names.length ? product : special > 0);
    const strong = special > 0 && special + Number(bound) > 1 && (special > 2 || cover >= (mineToo ? 0.5 : 0.6));
    const reach = all ? (met + slip * 0.8) / all : 0, near = special > 0 || slipped > 0 || taught || kin || (bound && (topic.length === 1 || (said.length > 0 && !more))) || (plain.length > 1 && plain.every(isMet))
      || (kind && !lost && (part || (mineToo && !topic.length)));
    // Ekip işi, açık olmayan iş gibi, ancak metnin kendisi onu gösteriyorsa adaydır.
    const enough = strong || kin || taught || ((special > 0 || slipped > 0) && reach >= 0.7) || (kind && !lost && part);
    const strange = names.length && !product ? codes.filter((c) => !has(whole, c)) : [], mixed = strange.some((c) => names.flat().some((w) => w.code && alike(c.key, w.key)));
    // Benzer kodlu başka bir ürünün işi, ortak bir çalışma da yoksa aday bile olmaz.
    if (mixed && !near && !enough) return [];
    const elsewhere = !!projectId && !!issue.projectId && projectId !== issue.projectId;
    const extra = (taught ? 3 : 0) + (projectId && issue.projectId ? (projectId === issue.projectId ? 0.4 : -0.6) : 0)
      + (issue.people.some((p) => people.includes(`@${fold(p.username)}`) || topic.some((w) => w.key === fold(p.name.split(' ')[0]!))) ? 0.4 : 0)
      + (issue.labels.some((l) => !groupOf(l) && keywords(l).some(isMet)) ? 0.3 : 0);
    const fits = mineToo && !issue.done ? near : enough, trust = elsewhere || part || mixed || (strange.length && special < 3) || !(special || slipped || kin || taught) ? 0 : strange.length ? 1 : 2;
    return [{
      issue, cover, reach, fit, known: taught, product, near, strong, kin, fits, akin: !fits && near && trust > 0, beside: !issue.done && product && more, elsewhere, trust,
      told: topic.length ? topic.filter((w) => has(whole, w) || (spoken && names.some((m) => has(m, w)))).length / topic.length : 1,
      score: ((met + slip * 0.5 + (kind && bound ? 0.5 + fit / 2 : 0)) * (mineToo ? 1.3 : 1) + (met || taught ? extra : 0)) * (issue.done ? 0.9 : 1),
    }];
  }).sort((a, b) => b.score - a.score || Number(!!a.issue.done) - Number(!!b.issue.done) || Number(isOwn(b.issue)) - Number(isOwn(a.issue)) || b.issue.at - a.issue.at || b.issue.iid - a.issue.iid);
}

/** Açık iş, açık olmayan bir işin gölgesinde kalmaz. */
export const shades = (rival: Ranked, r: Ranked) => !(rival.issue.done && !r.issue.done);
/** Modele sormadan söylenebilecek tek iş. Yakın ikinci bir iş varsa seçim yapılmaz. */
export function clearMatch(ranked: Ranked[]): Ranked | null {
  const [known, ...others] = ranked.filter((r) => r.known && r.trust > 1);
  if (known) return others.length || ranked.some((r) => r !== known && r.strong && r.cover > known.cover) ? null : known;
  const best = ranked[0];
  // Metin başka bir işi de anlatıyorsa tek başına bu iş açık sayılmaz.
  if (best?.strong && best.trust > 1 && best.cover >= (isOwn(best.issue) ? 0.7 : 0.85) && best.told >= 0.6) {
    const rivals = ranked.filter((r) => r !== best && shades(r, best) && ((r.near && r.score > best.score * 0.7) || (r.kin && !best.kin)));
    return rivals.length ? null : best;
  }
  // Ürünün adı ile çalışmanın türü birlikte: aynı üründe bu türden tek iş varsa. Ürünü bilinmeyen ekip işi ve başka sözcükle yazılan tür modele ya da kullanıcıya kalır.
  const [first, ...rest] = ranked.filter((r) => r.kin && r.trust > 1).sort((a, b) => b.fit - a.fit || Number(!!a.issue.done) - Number(!!b.issue.done));
  if (!first || !first.fit || !(first.product || isOwn(first.issue)) || first.told < 0.6 || rest.some((r) => shades(r, first) && r.fit > first.fit - 0.25)) return null;
  return ranked.some((r) => r !== first && !r.kin && r.strong && shades(r, first)) ? null : first;
}
/**
 * Modele gidecek en çok on beş aday: kullanıcının yakın işleri ve metnin gösterdiği ekip işleri önce.
 * Kalan yere yazılana benzeyen ekip işleri ve kapanmış işler, sonra adı geçen ürünün öbür işleri ile kullanıcının en son değişen işleri girer. Anlamca uyanı model seçer.
 */
export function shortlist(ranked: Ranked[], most: number = LIMITS.candidates): Ranked[] {
  const fits = ranked.filter((r) => r.fits), near = fits.filter((r) => isOwn(r.issue)), team = fits.filter((r) => !isOwn(r.issue)), kept = most - Math.min(5, team.length);
  const akin = ranked.filter((r) => r.akin), rest = ranked.filter((r) => !r.fits && !r.akin && !r.issue.done && (r.beside || (isOwn(r.issue) && !r.elsewhere))).sort((a, b) => Number(b.beside) - Number(a.beside) || b.issue.at - a.issue.at);
  return [...near.slice(0, kept), ...team, ...near.slice(kept), ...akin, ...rest].slice(0, most);
}

/** Başlığın önündeki ad, ayracıyla birlikte: “XXX | ”, “XXX — ”, “[XXX] ”. */
export const leadOf = (title: string): string | null => /^\[[^\]]{1,40}\]\s*/.exec(title)?.[0] ?? /^.{1,40}?(?:\s[—–|-]\s|:\s)/.exec(title)?.[0] ?? null;
/** Yapılan işi yazmayan başlık: boş, yalnız “KTR |”, “[KTR]”, “KTR:” ya da projenin adı. */
export function isPartial(title: string, project = ''): boolean {
  const name = title.trim(), rest = name.slice(leadOf(`${name} `)?.length ?? 0);
  return !rest.replace(/\[[^\]]*\]/g, '').trim() || /(?:\||\s[—–-])$/.test(rest) || fold(name) === fold(project);
}
/** Projenin işlerinde en çok kullanılan başlangıç. Yoksa projenin adından kurulur. */
export function usualLead(pool: Pool, project: Pick<Project, 'id' | 'name'> | null): string {
  if (!project) return '';
  const count = new Map<string, number>();
  for (const i of pool.issues) {
    const lead = i.projectId === project.id ? leadOf(i.title) : null;
    if (lead) count.set(lead, (count.get(lead) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? `${project.name} | `;
}

/** GitLab’da aranacak en çok iki sözcük, en belirleyicisi önce. Ekler aramayı daraltmasın diye uzun sözcüğün başı yeter. */
export function searchWords(text: string): string[] {
  const weigh = (w: Word) => (isGeneric(w) ? 0 : w.code ? 1 : 2), pieces = piecesOf(text), words: Word[] = [];
  for (const w of wordsOf(text)) if (!STOP.has(w.key) && !has(words, w)) words.push(w);
  return words.sort((a, b) => weigh(b) - weigh(a) || b.key.length - a.key.length).slice(0, 2)
    .map((w) => (w.code ? (pieces.find((p) => joinedKey(p) === w.key) ?? w.raw) : w.raw.slice(0, w.raw.length > 6 ? 5 : 4)));
}
/** Elle arama: numara ya da sözcükler. Boşsa sıra değişmez. Kapalı işler sonda durur. */
export function searchIssues(text: string, issues: PoolIssue[]): PoolIssue[] {
  const parts = fold(clean(text)).split(' ').filter(Boolean), number = /^#?(\d+)$/.exec(clean(text))?.[1];
  const found = issues.filter((i) => (number ? String(i.iid).startsWith(number) || i.title.includes(number)
    : parts.every((p) => fold(`${i.title} ${i.labels.join(' ')} ${i.people.map((x) => `@${x.username} ${x.name}`).join(' ')}`).includes(p))));
  const exact = (i: PoolIssue) => Number(String(i.iid) === number);
  return found.sort((a, b) => exact(b) - exact(a) || Number(!!a.done) - Number(!!b.done) || (parts.length ? Number(isOwn(b)) - Number(isOwn(a)) : 0));
}
