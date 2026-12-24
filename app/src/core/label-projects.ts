// GitLab’daki S3 etiketlerinden proje adayları. Ağa çıkmaz, kayıt değiştirmez: tabloyu hazırlar, seçilenleri `project.import` yazar.
// Ad etiketin kendisinden çıkar. Model yalnız aynı sözcüklerden daha düzgün bir ad verebilir, yeni sözcük ekleyemez.
import { systemOf, type PromptBook } from './ai-prompts.ts';
import { sameName } from './gitlab.ts';
import { groupOf, isProductName, keywords, labelName, sameWord } from './match.ts';
import type { Id, Project } from './model.ts';
import { clean, fold } from './text.ts';

/** Projenin etiketi ve onu taşıyan açık işlerin sayısı. Sunucu saymadıysa null. */
export interface ProjectLabel { name: string; open: number | null }
/** Önizlemenin satırı. Kullanıcı onaylayana kadar yalnız ekranda durur. */
export interface LabelRow {
  key: string;
  /** Kaynak etiket, GitLab’da yazıldığı gibi. Elle eklenen satırda null. */
  label: string | null;
  open: number | null;
  name: string;
  /** Bağlanacağı var olan proje. Null ise bu adla yenisi açılır. */
  projectId: Id | null;
  on: boolean;
  /** Etiket bir proje değil, işin türü olabilir: “Test”, “Toplantı”. Seçili gelmez. */
  kind: boolean;
  /** Kullanıcı satırı değiştirdi, modelin yanıtı artık ona dokunmaz. */
  own: boolean;
}

export const NAME_MAX = 60;
/** S3 grubunda ve okunabilir bir adı var. */
export const isSource = (label: string) => groupOf(label) === 'S3' && /[\p{L}\p{N}]/u.test(labelName(label));
/** Etiketin zaten eşlendiği proje. */
export const ownerOf = (projects: readonly Project[], label: string) => projects.find((p) => p.labels.some((l) => sameName(l, label)));
export const projectNamed = (projects: readonly Project[], name: string) => projects.find((p) => fold(p.name) === fold(name)) ?? projects.find((p) => sameName(p.name, name));

/** Daha hiçbir projeye eşlenmemiş S3 etiketleri. Çok işi olan önce gelir, iş türü olabilecekler sona kalır. */
export function labelRows(projects: readonly Project[], labels: readonly ProjectLabel[]): LabelRow[] {
  const seen: string[] = [];
  return labels.filter(({ name }) => isSource(name) && !ownerOf(projects, name) && !seen.some((x) => sameName(x, name)) && seen.push(name)).map(({ name: label, open }): LabelRow => {
    const name = clean(labelName(label), NAME_MAX), there = projectNamed(projects, name), kind = !there && !isProductName(name);
    return { key: label, label, open, name: there?.name ?? name, projectId: there?.id ?? null, on: !kind, kind, own: false };
  }).sort((a, b) => Number(a.kind) - Number(b.kind) || (b.open ?? 0) - (a.open ?? 0) || a.name.localeCompare(b.name, 'tr'));
}

// Yapay zekâ ile

/** Modelin bir etiket için söylediği. Ad null ise etiket proje değildir. */
export interface LabelName { label: string; name: string | null }
export interface LabelQuestion {
  system: string; user: string; schema: object;
  /** Sorudaki etiket sayısı. */
  records: number;
  /** Cevap istenen biçimde değilse null. Kurala uymayan satır atlanır, o etiketin adı olduğu gibi kalır. */
  read(answer: unknown): LabelName[] | null;
}
/** Bir istekte sorulan etiket. Ötekiler ardından sorulur, üç isteğe sığmayanın adı etiketten okunduğu gibi kalır. */
const PER_ASK = 40;
export const ASK_MAX = 3 * PER_ASK;

const schema = {
  type: 'object', required: ['projeler'], additionalProperties: false,
  properties: {
    projeler: {
      type: 'array',
      items: { type: 'object', required: ['no', 'ad'], additionalProperties: false, properties: { no: { type: 'integer' }, ad: { type: ['string', 'null'] } } },
    },
  },
};
export function labelQuestions(labels: readonly string[], projects: readonly string[], book?: PromptBook): LabelQuestion[] {
  const asked = labels.slice(0, ASK_MAX), system = systemOf(book, ['projects']), known = projects.slice(0, 60).map((p) => `- ${clean(p, NAME_MAX)}`);
  return Array.from({ length: Math.ceil(asked.length / PER_ASK) }, (_, i) => asked.slice(i * PER_ASK, (i + 1) * PER_ASK)).map((part) => ({
    system, schema, records: part.length,
    user: ['Etiketler:', ...part.map((l, i) => `${i + 1}. ${clean(l, 120)}`), ...(known.length ? ['Var olan projeler:', ...known] : [])].join('\n'),
    read(answer) {
      const said = (answer as { projeler?: unknown } | null)?.projeler, out = new Map<string, LabelName>();
      if (!Array.isArray(said)) return null;
      for (const x of said as ({ no?: unknown; ad?: unknown } | null)[]) {
        const label = part[Number(x?.no) - 1], name = x?.ad === null ? null : typeof x?.ad === 'string' ? nameFor(label ?? '', x.ad, projects) : undefined;
        if (label && name !== undefined && !out.has(label)) out.set(label, { label, name });
      }
      return [...out.values()];
    },
  }));
}
const bits = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Modelin adı ancak etiketteki sözcüklerden kuruluysa ya da etiketle ortak sözcüğü olan bir projenin adıysa alınır. */
function nameFor(label: string, said: string, projects: readonly string[]): string | undefined {
  const name = clean(said.replace(/["“”*`]/g, ''), NAME_MAX), source = labelName(label), words = bits(source);
  if (!name || !bits(name).length) return undefined;
  const there = projects.find((p) => sameName(p, name));
  if (there) return keywords(there).some((w) => keywords(source).some((x) => sameWord(w, x))) || sameName(there, source) ? there : undefined;
  return bits(name).every((w) => words.includes(w)) || sameName(name, source) ? name : undefined;
}
/** Modelin söylediklerini tabloya işler. Kullanıcının değiştirdiği satır olduğu gibi kalır. */
export function withNames(rows: readonly LabelRow[], names: readonly LabelName[], projects: readonly Project[]): LabelRow[] {
  const said = new Map(names.map((x) => [x.label, x.name]));
  return rows.map((r) => {
    const name = r.label === null || r.own ? undefined : said.get(r.label);
    if (name === undefined) return r;
    if (name === null) return { ...r, on: false, kind: true };
    const there = projectNamed(projects, name);
    // Yalnız “Test” gibi genel bir ad kalıyorsa model proje dese de seçimi kullanıcı yapar.
    const kind = !there && !isProductName(name);
    return { ...r, name: there?.name ?? name, projectId: there?.id ?? null, on: !kind, kind };
  });
}
