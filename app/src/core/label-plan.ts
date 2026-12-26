// Yeni issue’nun etiketleri: S3 ürün, S2 onun kullanıldığı platform, S1 işin türü, yanında her issue’ya konan takım etiketi.
// Hangi ürünün hangi platformlarda kullanıldığı eski issue’lardan çıkar. Kullanıcının Ayarlar’da yazdığı onun yerine geçer.
// S2 tahminle doldurulmaz: adaylar ikiye üçe iner, hangisi olduğu yazılandan ya da tek seçenek kaldığından anlaşılmıyorsa kullanıcı seçer.
import { GROUPS, groupOf, isProductName, labelName, sameWord, wordsOf, type Group, type PoolIssue, type Word } from './match.ts';
import type { Project } from './model.ts';
import { clean, fold } from './text.ts';

/** Kullanıcının düzeni. Bağlı GitLab projesine aittir. */
export interface LabelPlan {
  /** Her issue’ya konan takım etiketi. Yazmıyorsa eski issue’lardan bulunur, null ise konmaz. */
  team?: string | null;
  /** Etiket → kısa açıklaması: “kod, hata düzeltme”. Seçerken buna da bakılır. */
  notes: Record<string, string>;
  /** S3 → kullanıcının seçtiği S2’ler. Burada yazmayan ürününki eski issue’lardan çıkar. */
  pairs: Record<string, string[]>;
  /** S1 ile S2 → kullanıcının seçtiği şablon. */
  templates: Record<string, string>;
}
/** Ayarlar’dan gelen değişiklik. Null olan satır silinir, kendiliğinden bulunana dönülür. */
export interface PlanPatch {
  team?: string | null; ownTeam?: false;
  notes?: Record<string, string | null>; pairs?: Record<string, string[] | null>; templates?: Record<string, string | null>;
}
export const NOTE_MAX = 80, CHOICES = 3;
export const noPlan = (): LabelPlan => ({ notes: {}, pairs: {}, templates: {} });
export const GROUP_NAMES: Record<Group, string> = { S3: 'Ürün', S2: 'Platform', S1: 'İşin türü' };
/** Seçim sırası: önce ürün, sonra platformu, en son işin türü. */
export const ORDER = ['S3', 'S2', 'S1'] as const satisfies readonly Group[];

const isText = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const entries = <T>(x: unknown, ok: (v: unknown) => v is T): [string, T][] => (typeof x === 'object' && x && !Array.isArray(x) ? Object.entries(x).filter((e): e is [string, T] => !!e[0] && ok(e[1])) : []);
const isList = (x: unknown): x is string[] => Array.isArray(x) && x.every(isText);
/** Kayıttaki düzen. Tanınmayan satır atlanır. */
export function readPlan(saved: unknown): LabelPlan {
  const p = (typeof saved === 'object' && saved ? saved : {}) as Partial<LabelPlan>;
  return {
    ...((isText(p.team) || p.team === null) && { team: p.team }), notes: Object.fromEntries(entries(p.notes, isText).map(([l, n]) => [l, clean(n, NOTE_MAX)])),
    pairs: Object.fromEntries(entries(p.pairs, isList)), templates: Object.fromEntries(entries(p.templates, isText)),
  };
}
export function patchPlan(plan: LabelPlan, patch: PlanPatch): LabelPlan {
  const put = <T>(old: Record<string, T>, now: Record<string, T | null> = {}) => ({ ...old, ...now }) as Record<string, T>, { team, ...rest } = plan;
  return readPlan({
    ...rest, ...(patch.ownTeam !== false && { team: patch.team !== undefined ? patch.team : team }),
    notes: put(plan.notes, patch.notes), pairs: put(plan.pairs, patch.pairs), templates: put(plan.templates, patch.templates),
  });
}

/** Bir ürünün platformları, sık geçen önce. */
export interface Platforms {
  labels: string[];
  /** Kullanıcı yazdı ya da eski issue’larda hep aynısı geçiyor: tek olan sorulmadan seçilebilir. */
  firm: boolean;
  /** Kullanıcının kendi listesi. */
  own: boolean;
}
export type Pairs = Record<string, Platforms>;
type Labelled = Pick<PoolIssue, 'labels'>;
/** S3 → birlikte kullanıldığı S2’ler. Yalnız ikisini de taşıyan issue sayılır. */
export function pairsOf(issues: readonly Labelled[], plan: LabelPlan): Pairs {
  const count = new Map<string, Map<string, number>>();
  for (const { labels } of issues) for (const s3 of labels.filter((l) => groupOf(l) === 'S3')) {
    const of = count.get(s3) ?? count.set(s3, new Map()).get(s3)!;
    for (const s2 of new Set(labels)) if (groupOf(s2) === 'S2') of.set(s2, (of.get(s2) ?? 0) + 1);
  }
  const seen = [...count].map(([s3, of]): [string, Platforms] => {
    const all = [...of].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr'));
    return [s3, { labels: all.map(([l]) => l), firm: all.length === 1 && all[0]![1] > 1, own: false }];
  });
  return Object.fromEntries([...seen, ...Object.entries(plan.pairs).map(([s3, labels]): [string, Platforms] => [s3, { labels, firm: true, own: true }])]);
}

/** Etiketin tanındığı sözler: adı ve virgülle ayrılan açıklamaları. Genel sözcükten oluşan söz ürün ya da platform sayılmaz. */
const namesOf = (label: string, notes: LabelPlan['notes']): Word[][] => [labelName(label), ...(notes[label] ?? '').split(/[,;]/)].filter(isProductName).map(wordsOf).filter((w) => w.length > 0);
/** Yazılanda adı geçen etiketler. Daha uzun bir adın içinde geçen ad ayrıca söylenmiş sayılmaz. */
export function mentioned(text: string, labels: readonly string[], notes: LabelPlan['notes'] = {}): string[] {
  const typed = wordsOf(text), inside = (part: Word[], all: Word[]) => part.every((w) => all.some((x) => sameWord(x, w)));
  const found = labels.flatMap((label) => namesOf(label, notes).filter((n) => inside(n, typed)).map((words) => ({ label, words })));
  return [...new Set(found.filter((f) => !found.some((g) => g.label !== f.label && g.words.length > f.words.length && inside(f.words, g.words))).map((f) => f.label))];
}

/** Yazılanın ürünü: adı tek başına geçen, yoksa seçili projenin etiketi, o da yoksa modelin dediği. */
export function productFor(text: string, labels: readonly string[], project: Pick<Project, 'name' | 'labels'> | null, notes: LabelPlan['notes'], said: string | null = null): string | null {
  const told = mentioned(text, labels, notes), same = (a: string, b: string) => fold(labelName(a)) === fold(labelName(b));
  const own = project ? labels.filter((l) => project.labels.some((p) => p === l || same(p, l)) || fold(labelName(l)) === fold(project.name)) : [];
  if (told.length === 1) return told[0]!;
  const both = own.filter((l) => told.includes(l));
  if (both.length === 1) return both[0]!;
  return own.length === 1 && !told.length ? own[0]! : said && labels.includes(said) && (!told.length || told.includes(said)) ? said : null;
}

export interface PlatformPick {
  /** Kullanıcıya gösterilecek en çok üç S2, en olası önce. */
  choices: string[];
  /** Sorulmadan seçilebilen. */
  sure: string | null;
}
/** `all` projedeki bütün S2’lerdir, sık kullanılan önce. `hint` modelin dediğidir, yalnız sırayı değiştirir. */
export function platformsFor(pairs: Pairs, s3: string | null, all: readonly string[], text: string, notes: LabelPlan['notes'], hint: string | null = null): PlatformPick {
  const of = s3 ? pairs[s3] : undefined, told = mentioned(text, all, notes);
  // Ürünün platformu bilinmiyorsa projede en sık geçenler gösterilir. Kullanıcı boş liste yazdıysa bu ürünün platformu yoktur.
  const base = of && (of.own || of.labels.length) ? of.labels : all, first = [...told, ...(hint && base.includes(hint) ? [hint] : [])];
  return { choices: [...new Set([...first, ...base])].slice(0, CHOICES), sure: told.length === 1 ? told[0]! : !told.length && of?.firm && of.labels.length === 1 ? of.labels[0]! : null };
}

/** İşin türü, yalnız etiketlerin adına ve açıklamasına bakarak. Birden çok tür eşit uyuyorsa null. */
export function kindFor(text: string, labels: readonly string[], notes: LabelPlan['notes']): string | null {
  const typed = wordsOf(text), score = (l: string) => wordsOf(`${labelName(l)} ${notes[l] ?? ''}`).filter((w) => typed.some((t) => sameWord(t, w))).length;
  const [best, next] = labels.map((label) => ({ label, n: score(label) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  return best && best.n > (next?.n ?? 0) ? best.label : null;
}

/** Grupsuz etiketler, sık kullanılan önce. Takım etiketi bunlardan biridir. */
export function plainLabels(issues: readonly Labelled[]): string[] {
  const count = new Map<string, number>();
  for (const { labels } of issues) for (const l of new Set(labels)) if (!groupOf(l)) count.set(l, (count.get(l) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([l]) => l);
}
/** Kullanıcının seçtiği takım etiketi. Seçmediyse kendi issue’larının çoğunda geçen grupsuz etiket. */
export function teamOf(issues: readonly (Labelled & Pick<PoolIssue, 'tie'>)[], plan: LabelPlan): string | null {
  if (plan.team !== undefined) return plan.team;
  const mine = issues.filter((i) => i.tie === 'assigned'), [top] = plainLabels(mine);
  return top && mine.length > 2 && mine.filter((i) => i.labels.includes(top)).length >= mine.length * 0.6 ? top : null;
}

/** Şablon seçiminin saklandığı satır. */
export const templateKey = (labels: Pick<Record<Group, string | null>, 'S1' | 'S2'>) => `${labels.S1 ?? ''}\n${labels.S2 ?? ''}`;
export const templateOwner = (key: string) => key.split('\n').filter(Boolean).map(labelName).join(' + ');
/** Modele giden notlar: yalnız isteğe konan etiketlerinki. */
export const notesFor = (notes: LabelPlan['notes'], labels: Record<Group, string[]>) => Object.fromEntries(GROUPS.flatMap((g) => labels[g]).filter((l) => notes[l]).map((l) => [l, notes[l]!]));
