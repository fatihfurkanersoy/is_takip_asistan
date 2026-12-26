// GitLab’ın yeni iş formu: başlık, seçilen şablon ve onda olmayan etiketler. Asistan formu göndermez, iş açmaz; kullanıcı tarayıcıda bakıp kendisi gönderir.
// Şablonun içi değişmez. Etiketler en alta `/label` satırı olarak eklenir, GitLab onları gönderilince kendisi koyar.
import { templateKey, type LabelPlan } from './label-plan.ts';
import { GROUPS, groupOf, labelName, sameWord, wordsOf, type Group, type Labels } from './match.ts';
import { clean, fold } from './text.ts';

/** GitLab’ın başlık sınırı. */
export const TITLE_MAX = 255;
/** Windows’un tarayıcıya güvenle ilettiği adres. Daha uzunu kesilebilir. */
export const URL_MAX = 2000;

export interface Template { name: string; text: string }

// Etiket satırı

/** Şablonun `/label` satırlarındaki etiketler: `~"S1::Yazılım"`, `~ekip`. */
export const quickLabels = (text: string): string[] => [...text.matchAll(/^[ \t]*\/labels?\b(.*)$/gim)].flatMap(([, line]) => [...line!.matchAll(/~(?:"([^"]+)"|([^\s"~,]+))/g)].map((m) => (m[1] ?? m[2]!).trim()));
/** Şablonda zaten olmayan etiketler. */
export function missingLabels(labels: readonly (string | null)[], text = ''): string[] {
  const there = new Set(quickLabels(text).map(fold));
  return [...new Set(labels.filter((l): l is string => !!l))].filter((l) => !there.has(fold(l)));
}
export const labelLine = (labels: readonly string[]) => (labels.length ? `/label ${labels.map((l) => `~"${l}"`).join(' ')}` : '');

// Şablon

/** `own` kullanıcının seçtiği, `label` etiketleri ya da adı uyan, `like` eski issue’larda kullanılan, `only` varsayılan ya da tek şablon. */
export type TemplateBy = 'own' | 'label' | 'like' | 'only';
export interface TemplatePick { name: string | null; by: TemplateBy | null; close: string[] }
/** Şablonun hangi etiketler için olduğu: içindeki `/label` satırı, yoksa adında geçen etiket adları. */
function aboutOf({ name, text }: Template, known: Record<Group, readonly string[]>, group: Group): string[] {
  const written = quickLabels(text).filter((l) => groupOf(l) === group);
  if (written.length) return written;
  // Tek sözcüklük “Yazılım” gibi genel adlar da burada sayılır, şablonun adı zaten kısadır.
  const words = wordsOf(name.replace(/[_-]+/g, ' ')), named = known[group].filter((l) => { const w = wordsOf(labelName(l)); return w.length > 0 && w.every((x) => words.some((y) => sameWord(x, y))); });
  return named.filter((l) => !named.some((m) => m !== l && wordsOf(labelName(m)).length > wordsOf(labelName(l)).length));
}
/**
 * S1 ile S2’ye uyan şablon. Kullanıcının seçtiği önce gelir. Başka bir tür ya da platform için olduğu yazan şablon hiç seçilmez.
 * Birden çok şablon eşit uyuyorsa ya da hiçbiri bir şey söylemiyorsa `close` ile döner, karar eski issue’lara bakılarak verilir.
 */
export function pickTemplate(templates: readonly Template[], labels: Labels, known: Record<Group, readonly string[]>, plan: LabelPlan): TemplatePick {
  const own = plan.templates[templateKey(labels)], saved = templates.find((t) => t.name === own);
  if (saved) return { name: saved.name, by: 'own', close: [] };
  const rated = templates.flatMap((t) => {
    let score = 0;
    for (const g of GROUPS) {
      const about = aboutOf(t, known, g).map(fold);
      if (!about.length || !labels[g]) continue;
      if (!about.includes(fold(labels[g]))) return [];
      score++;
    }
    return [{ name: t.name, score }];
  });
  const top = Math.max(0, ...rated.map((r) => r.score)), best = rated.filter((r) => r.score === top).map((r) => r.name);
  if (top && best.length === 1) return { name: best[0]!, by: 'label', close: [] };
  return { name: null, by: null, close: best };
}
/** Hiçbir şey seçtirmediyse: varsayılan adlı ya da tek şablon. */
export const lastTemplate = (close: readonly string[]): TemplatePick => {
  const name = close.find((n) => /^(?:default|varsayılan)$/i.test(n)) ?? (close.length === 1 ? close[0]! : null);
  return { name, by: name ? 'only' : null, close: [...close] };
};

/** Metnin iskeleti: başlıkları, kalın yazılmış satır başları ve “Alan:” satırları. İçi doldurulmuş şablon da böyle tanınır. */
const bones = (text: string) => new Set(text.split(/\r?\n/).flatMap((line) => {
  const l = line.trim(), found = /^#{1,6}\s+(.+)$/.exec(l)?.[1] ?? /^(?:[-*]\s+)?\*\*(.+?)\*\*/.exec(l)?.[1] ?? /^([^|:/]{3,40}):(?:\s|$)/.exec(l)?.[1] ?? (/^\|.*\|$/.test(l) && !/^[|\s:-]+$/.test(l) ? l : undefined);
  const key = found && fold(found.replace(/[*_:#]+/g, ' ')).trim();
  return key ? [key] : [];
}));
/** Eski issue’ların açıklamaları en çok hangi şablona benziyor? Yarısından azı benziyorsa ya da iki şablon yakınsa null. */
export function likeTemplate(templates: readonly Template[], descriptions: readonly string[]): string | null {
  const said = descriptions.map(bones).filter((b) => b.size);
  if (!said.length) return null;
  const rated = templates.map((t) => {
    const own = bones(t.text), share = (b: Set<string>) => [...own].filter((x) => b.has(x)).length / Math.max(own.size, b.size * 0.75);
    return { name: t.name, score: own.size ? said.reduce((n, b) => n + share(b), 0) / said.length : 0 };
  }).sort((a, b) => b.score - a.score);
  const [best, next] = rated;
  return best && best.score >= 0.5 && best.score > (next?.score ?? 0) + 0.1 ? best.name : null;
}

// Adres

/** Sunucunun sürümü. Bilinmiyorsa null. */
export const versionOf = (text: string | null | undefined): [number, number] | null => { const m = /^(\d+)\.(\d+)/.exec(text ?? ''); return m ? [Number(m[1]), Number(m[2])] : null; };
/** Sunucu açıklamayı şablonun sonuna mı ekler? GitLab 14.9 – 18.5 ekler, 18.6’dan sonra onun yerine geçirir. */
const appendsTo = ([major, minor]: [number, number]) => (major === 14 && minor >= 9) || (major > 14 && major < 18) || (major === 18 && minor < 6);
/** Şablonun metni adrese konacak mı? O zaman metnin güncel olması gerekir. */
export const needsText = (version: [number, number] | null) => !version || !appendsTo(version);
export interface FormAsk {
  title: string; template: Template | null;
  /** Seçilen etiketler. */
  labels: readonly (string | null)[];
  version: [number, number] | null;
}
export interface FormPlace {
  url: string;
  /** Adrese sığmayan etiket satırı. Panoya kopyalanır, kullanıcı açıklamanın sonuna yapıştırır. */
  paste: string | null;
}
/**
 * Bağlı projenin yeni iş formu. Sunucunun taban yolu ve projenin alt grupları korunur, adrese anahtar ve günlük metni girmez.
 * Açıklama şablonun yerine geçiyorsa ya da sürüm bilinmiyorsa şablonun metni de açıklamaya konur.
 */
export function issueForm({ url, project }: { url: string; project: string }, { title, template, labels, version }: FormAsk): FormPlace {
  const at = `${url}/${project.split('/').map(encodeURIComponent).join('/')}/-/issues/new`, name = clean(title, TITLE_MAX), line = labelLine(missingLabels(labels, template?.text));
  const address = (fields: Record<string, string | undefined>) => {
    const query = Object.entries(fields).filter((f) => f[1]).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!)}`).join('&');
    return query ? `${at}?${query}` : at;
  };
  const plain = { 'issue[title]': name, issuable_template: template?.name };
  if (!line) return { url: address(plain), paste: null };
  const full = address(!needsText(version) ? { ...plain, 'issue[description]': `\n\n${line}\n` } : { 'issue[title]': name, 'issue[description]': template ? `${template.text.trimEnd()}\n\n${line}\n` : `\n\n${line}\n` });
  return full.length <= URL_MAX ? { url: full, paste: null } : { url: address(plain), paste: line };
}
