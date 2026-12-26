// Tek istekte sorulan öneri: çalışmaya uyan iş, aynı işe girecek öbür kayıtlar, yoksa yeni işin başlığı ile etiketleri, uygunsa yazım düzeltmesi.
// Çalışma metni, işler ve tercihler güvenilmeyen veridir. Modelin yanıtı burada denetlenmeden hiçbir yere geçmez, adres ve komut içeremez.
import { prefLine, type Pref } from './ai-memory.ts';
import { systemOf, type PromptBook, type PromptId } from './ai-prompts.ts';
import { LIMITS } from './assist-limits.ts';
import { grounded, parseAnswer, related } from './brief.ts';
import type { Day } from './dates.ts';
import { TITLE_MAX } from './issue-form.ts';
import { notesFor } from './label-plan.ts';
import { clearMatch, DONE_NAMES, GROUPS, isOwn, isPartial, isSolid, keywords, noLabels, sameWord, shades, wordsOf, type Group, type Labels, type PoolIssue, type Ranked, type Tie } from './match.ts';
import { clean, fold } from './text.ts';
import { safeFix } from './wording.ts';

/** İstenen bölümler: işi bul, aynı işin öbür kayıtlarını bul, yeni iş hazırla, yazımı düzelt. */
export const PARTS = ['match', 'group', 'issue', 'text'] as const satisfies readonly PromptId[];
export type Part = (typeof PARTS)[number];
export interface Subject {
  text: string;
  /** Formda seçili projenin adı. */
  project: string | null;
  issues: PoolIssue[]; labels: Record<Group, string[]>; prefs: Pref[];
  /** Kullanıcının etiketler için yazdığı açıklamalar. */
  notes?: Record<string, string>;
  /** Aynı işe girebilecek öbür kayıtlar. Modele sıra numaralarıyla gider, kimlikleri gitmez. */
  mates?: { title: string; day: Day; project: string | null }[];
  /** Kullanıcının aynı iş için seçili bıraktığı kayıtlar. Başlık onları da kapsar. */
  chosen?: string[];
  /** Kullanıcının “yeniden öner” dediği başlık. */
  avoid?: string;
}
/** Modelin bağlamı. `capacity` bilinmiyorsa sıfır, `shortenAt` otomatik kısaltma kapalıysa sıfırdır. */
export interface Room { capacity: number; shortenAt: number }
export interface Composed {
  system: string; user: string; schema: object; prefs: Pref[]; labels: number;
  /** İsteğin tahmini boyu ve ona ayrılan yer. Sığmayan istek gönderilmez. */
  tokens: number; room: number;
  /** Sığsın diye çıkarılan veri, kullanıcının okuyacağı sözle. Yönergeler hiç kısalmaz. */
  cuts: string[];
}
/** Denemede kullanılan uydurma işler: ürünü ve çalışması uyan, ürünü ayrılan, kapanmış olan. */
export const EXAMPLES: PoolIssue[] = ([
  [1, 'XYZ | Toplantı&Destek', null, ['S1::Destek']], [2, 'XYZ | Ölçüm yazılımı', null, ['S1::Yazılım', 'S3::Ölçüm']], [3, 'XYK | Toplantı&Destek', null, ['S1::Destek']], [4, 'XYZ | Kart tasarımı', 'closed', ['S1::Donanım', 'S3::Kart']],
] as const).map(([iid, title, done, labels]) => ({ iid, title, labels: [...labels], link: { project: 'ornek', iid, url: `ornek:${iid}` }, tie: 'team', people: [], done, due: null, at: 0, projectId: null }));
/** Aynı denemenin uydurma günlük kayıtları. */
export const EXAMPLE_MATES: NonNullable<Subject['mates']> = [['XYZ ölçüm ekranındaki hatayı düzelttim', '2026-01-05'], ['XYZ haftalık toplantısı', '2026-01-06'], ['XYK kart çizimi', '2026-01-07']].map(([title, day]) => ({ title: title!, day: day!, project: null }));
export const fits = ({ tokens, room }: Pick<Composed, 'tokens' | 'room'>) => tokens <= room;

// İstek

const TIES: Record<Tie, string> = { assigned: 'bana atanmış', mentioned: 'beni anıyor', linked: 'görevime bağlı', team: 'ekip' };
const orNull = { type: ['string', 'null'] };
function schemaOf(parts: readonly Part[]) {
  const properties = {
    ...(parts.includes('match') && { eslesme: { type: 'string', enum: ['guclu', 'belirsiz', 'yok'] }, is: { type: ['integer', 'null'] } }),
    ...(parts.includes('group') && { ayni: { type: 'array', items: { type: 'integer' } } }),
    ...(parts.includes('issue') && { baslik: orNull, s1: orNull, s2: orNull, s3: orNull }),
    ...(parts.includes('text') && { metin: orNull }),
  };
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}
/** Yaklaşık değerdir, ekranda “tahmini” diye yazılır. Türkçe metinde bir token üç harf kadardır. */
export const guessTokens = (text: string) => Math.ceil(text.length / 3);

/** Modele giden veri. Kısalırken çalışma, yönergeler ve iş numaraları hep kalır. */
interface Load { subject: Subject; prefs: Pref[]; title: number; labels: number; mates: number; bare: boolean }
const labelsIn = (labels: Subject['labels'], most: number) => Object.fromEntries(GROUPS.map((g) => [g, labels[g].slice(0, most)])) as Subject['labels'];
const dataOf = ({ subject: { text, project, issues, labels, avoid, notes = {}, mates = [], chosen = [] }, prefs, title, labels: most, mates: few, bare }: Load, parts: readonly Part[]) => JSON.stringify({
  calisma: text, ...(project && { proje: project }), ...(avoid && { begenilmeyen_baslik: avoid }),
  ...(parts.includes('match') && {
    isler: issues.map((i) => ({
      no: i.iid, baslik: clean(i.title, title), kimin: TIES[i.tie], ...(i.done && { durum: DONE_NAMES[i.done] }),
      ...(!bare && i.people.length && { kisiler: i.people.map((p) => `@${p.username}`) }), ...(!bare && i.labels.length && { etiketler: i.labels }),
    })),
  }),
  ...(parts.includes('group') && { kayitlar: mates.slice(0, few).map((m, i) => ({ kayit: i + 1, is: clean(m.title, title), gun: m.day, ...(m.project && { proje: m.project }) })) }),
  ...(parts.includes('issue') && {
    ...(chosen.length && { birlikte: chosen.slice(0, few).map((t) => clean(t, title)) }), etiketler: labelsIn(labels, most),
    ...(Object.keys(notesFor(notes, labelsIn(labels, most))).length && { etiket_notlari: notesFor(notes, labelsIn(labels, most)) }),
  }),
  ...(prefs.length && { tercihler: prefs.map(prefLine) }),
});

/** Kısalan yükten neler çıktı? */
function cutsOf({ subject: { issues, labels, prefs: all, mates = [] }, prefs, title, labels: most, mates: few, bare }: Load, parts: readonly Part[]): string[] {
  const long = issues.filter((i) => clean(i.title).length > title).length, over = GROUPS.reduce((n, g) => n + Math.max(0, labels[g].length - most), 0), dropped = all.length - prefs.length, finds = parts.includes('match');
  return [
    ...(finds && bare && issues.some((i) => i.people.length || i.labels.length) ? ['işlerin kişileri ve etiketleri'] : []), ...(dropped ? [`${dropped} tercih`] : []),
    ...(finds && long ? [`${long} iş adının ${title} harften sonrası`] : []), ...(parts.includes('issue') && over ? [`${over} etiket adı`] : []),
    ...(parts.includes('group') && mates.length > few ? [`${mates.length - few} günlük kaydı`] : []),
  ];
}

/**
 * Tek isteğin metni. Sığmıyorsa sırayla yinelenen bilgi, en az ilgili tercihler ve uzun ayrıntılar yerelde çıkar, ne çıktığı da döner.
 * Ek bir özetleme isteği yapılmaz. Yine sığmıyorsa istek gönderilmez (`fits`).
 */
export function compose(parts: readonly Part[], subject: Subject, book: PromptBook | undefined, { capacity, shortenAt }: Room): Composed {
  const wants = (p: Part) => parts.includes(p), system = systemOf(book, parts);
  const room = (capacity || LIMITS.smallest) - LIMITS.answer, target = shortenAt ? Math.min(room, (capacity || LIMITS.smallest) * (shortenAt / 100) - LIMITS.answer) : room;
  const size = (load: Load) => guessTokens(system) + guessTokens(dataOf(load, parts));
  const cuts: ((l: Load) => Load)[] = [
    (l) => ({ ...l, bare: true }),
    ...subject.prefs.map(() => (l: Load) => ({ ...l, prefs: l.prefs.slice(0, -1) })),
    (l) => ({ ...l, title: 100, labels: 12 }), (l) => ({ ...l, mates: LIMITS.fewMates }), (l) => ({ ...l, title: 50, labels: 5 }),
  ];
  let load: Load = { subject, prefs: subject.prefs, title: 200, labels: LIMITS.labels, mates: LIMITS.mates, bare: false }, cut = 0;
  if (shortenAt) while (cut < cuts.length && size(load) > target) load = cuts[cut++]!(load);
  const labels = wants('issue') ? GROUPS.reduce((n, g) => n + Math.min(load.labels, subject.labels[g].length), 0) : 0;
  return { system, user: dataOf(load, parts), schema: schemaOf(parts), tokens: size(load), room, prefs: load.prefs, labels, cuts: cutsOf(load, parts) };
}

// Yanıt

export interface Answer {
  /** Null sorulmadı demektir. */
  match: 'strong' | 'unsure' | 'none' | null;
  iid: number | null; title: string | null; labels: Labels;
  /** Aynı işe giren kayıtların sırası, sıfırdan başlar. Sorulmadıysa ya da okunamadıysa null. */
  mates: number[] | null;
  /** Düzeltilmiş çalışma metni. */
  text: string | null;
}
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const optional = (x: unknown) => x === undefined || x === null || typeof x === 'string';

/**
 * Modelin yanıtı. Biçimi bozuksa ya da gönderilmeyen bir numara içeriyorsa null döner:
 * bozuk yanıttan ne bağlantı ne de “uygun iş yok” kararı çıkar.
 */
export function readAnswer(raw: string, parts: readonly Part[], subject: Subject): Answer | null {
  const x = parseAnswer(raw), out: Answer = { match: null, iid: null, title: null, labels: noLabels(), mates: null, text: null };
  if (!isObject(x) || ![x.baslik, x.s1, x.s2, x.s3, x.metin].every(optional)) return null;
  if (parts.includes('match')) {
    const said = typeof x.eslesme === 'string' ? fold(x.eslesme.trim()) : '', iid = x.is === null || x.is === undefined || x.is === '' ? null : Number(String(x.is).replace(/^#/, ''));
    if (!['guclu', 'belirsiz', 'yok'].includes(said) || (iid !== null && !subject.issues.some((i) => i.iid === iid)) || (said === 'guclu' && iid === null)) return null;
    // Hem “yok” deyip hem numara veren model emin değildir.
    Object.assign(out, { match: said === 'guclu' ? 'strong' : said === 'yok' && iid === null ? 'none' : 'unsure', iid } satisfies Partial<Answer>);
  } else if (parts.some((p) => p !== 'group') && !parts.some((p) => ({ group: 'ayni', issue: 'baslik', text: 'metin', match: '' })[p] in x)) return null;
  // Gönderilmeyen numara atılır, liste gelmediyse eldeki bilgi geçerlidir. Bağlanacak kayıtları zaten kullanıcı onaylar.
  if (parts.includes('group') && Array.isArray(x.ayni)) out.mates = [...new Set(x.ayni.map((n) => Number(n) - 1))].filter((i) => Number.isInteger(i) && !!subject.mates?.[i]).sort((a, b) => a - b);
  if (parts.includes('issue')) {
    out.title = tidyTitle(x.baslik, subject, [...(subject.chosen ?? []), ...(out.mates ?? []).map((i) => subject.mates![i]!.title)]);
    for (const g of GROUPS) out.labels[g] = known(subject.labels[g], x[g.toLowerCase()]);
  }
  if (parts.includes('text')) out.text = safeFix(subject.text, x.metin);
  return out;
}
/** Etiket uydurulamaz: yalnız projede bulunan, oradaki yazılışıyla. */
const known = (labels: string[], said: unknown) => (typeof said === 'string' ? (labels.find((l) => l === said.trim()) ?? labels.find((l) => fold(l) === fold(said.trim())) ?? null) : null);
/** Tek satır, adressiz, yapılan işi yazan ve çalışmaya ya da onunla aynı işe giren kayıtlara (`others`) dayanan başlık. Metinde ya da işlerde geçmeyen sayı uydurulmuştur. */
function tidyTitle(said: unknown, { text: own, project, issues, avoid }: Subject, others: string[]): string | null {
  if (typeof said !== 'string') return null;
  // Yalnız başlığı saran işaretler atılır. “3*3” ve başlığın içindeki tırnaklar durur.
  const title = clean(said.replace(/\*\*|`/g, '').replace(/^\s*["“«*]([^"“”«»*]*)["”»*]\s*$/, '$1')).replace(/[\s.…]+$/, '');
  if (title.length < 4 || title.length > TITLE_MAX || /https?:|www\.|<|>/i.test(title) || title === avoid || isPartial(title, project ?? '')) return null;
  if (!grounded(title, [own, project ?? '', ...others, ...issues.map((i) => i.title)].join(' '))) return null;
  const text = [own, ...others].join(' '), typed = wordsOf(text);
  return related(title, text) || keywords(title).some((w) => typed.some((t) => sameWord(t, w))) ? title : null;
}

// Karar

export interface Verdict {
  /** Önerilecek tek iş. */
  issue: PoolIssue | null;
  /** Karar verilemeyen yakın işler. Seçmek kullanıcıya kalır. */
  near: PoolIssue[];
  /** Değerlendirme tamamlandı ve uyan güçlü bir iş çıkmadı. Yeni iş ancak o zaman önerilir, yanıt gelmemesi bunu söylemez. */
  none: boolean;
  /** Tek, açık ve metnin kendisinin de gösterdiği iş. Kullanıcı daha dokunmadan ancak böyle bir iş, yalnız açık formda seçilebilir. */
  sure: boolean;
}
export const undecided: Verdict = { issue: null, near: [], none: false, sure: false };
const OPTIONS = 3;
/** Yerel kuralların yetersiz bulduğu iş, model seçtiyse ancak yazılanın en az bu kadarını anlatıyorsa tek öneri olur. Azsa kullanıcının açıp bakacağı seçenektir. */
const TOLD = 0.5;
/** Yerelde güçlü duran, kararı bozabilecek iş. Açık iş, açık olmayanın gölgesinde kalmaz. */
const isRival = (r: Ranked, said?: Ranked) => r !== said && r.trust > 0 && isSolid(r) && (r.kin || r.cover >= 0.7) && (!said || shades(r, said));
/**
 * Modelin dediği, eldeki en güncel işlerle birlikte tartılır. Metnin desteklemediği iş kesin öneri olmaz: ürünü tutuyorsa ya da kullanıcının kendi işiyse seçenek olur.
 * Yazılana yalnız benzeyen ekip işini ve kapanmış işi model seçerse o iş önerilir, bağlamak kullanıcıya kalır.
 * Yerelde güçlü duran başka bir iş varsa ikisi de gösterilir, o iş varken “yok” da kabul edilmez.
 */
export function judge({ match, iid }: Pick<Answer, 'match' | 'iid'>, ranked: Ranked[]): Verdict {
  if (match === null) return undecided;
  const said = ranked.find((r) => r.issue.iid === iid), rivals = ranked.filter((r) => isRival(r, said));
  if (match === 'none') return rivals.length ? { ...undecided, near: rivals.slice(0, OPTIONS).map((r) => r.issue) } : { ...undecided, none: true };
  const solid = !!said && isSolid(said), close = rivals.some((r) => !solid || r.score > said!.score * 0.7 || (r.kin && !said!.kin));
  // Tanınmayan bir kod yazılmışsa model de dese kullanıcıya sorulur.
  if (match === 'strong' && said && (said.fits || (said.akin && said.told >= TOLD)) && said.trust && !close) return { ...undecided, issue: said.issue, sure: solid && said.trust > 1 && !said.issue.done };
  const rest = ranked.filter((r) => r !== said && r.fits && r.score > 0), offered = said && (said.fits || said.akin || said.beside || (isOwn(said.issue) && !rest.length));
  return { ...undecided, near: [...(offered ? [said] : []), ...rest].slice(0, OPTIONS).map((r) => r.issue) };
}
/** Model kapalıyken, yanıt vermeyince ya da süresi dolunca eldeki bilginin söylediği. “Uygun iş yok” demez. */
export function guess(ranked: Ranked[]): Verdict {
  const clear = clearMatch(ranked);
  if (clear) return { ...undecided, issue: clear.issue, sure: !clear.issue.done };
  return { ...undecided, near: ranked.filter((r) => r.fits && r.score > 0 && (isSolid(r) || r.reach >= 0.5)).slice(0, OPTIONS).map((r) => r.issue) };
}
