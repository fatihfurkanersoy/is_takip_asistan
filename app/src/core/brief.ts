// Yerel yapay zekâya ne sorulacağı ve cevabın ne zaman kabul edileceği.
// Cevap yalnız kayıtlardaki bilgiye dayanıyorsa gösterilir. Kullanıcının yazdığının yerine geçmez, iş eklemez.
import { isEdited, promptOf, type PromptId, type Prompts } from './ai-prompts.ts';
import type { Context } from './commands.ts';
import { addDays, dayAt, dayName, instant, type Day } from './dates.ts';
import { activeProjects, allSteps, Draft, type Change, type Id, type Project, type State } from './model.ts';
import { nextStep, nextTask } from './plan.ts';
import { clean, fold } from './text.ts';

export interface Allowed {
  status: boolean; day: boolean; tasks: boolean;
  /** Kullanıcının düzenlediği yönergeler. */
  prompts?: Partial<Prompts>;
}
export interface Question {
  id: string; job: PromptId;
  /** Soruda geçen kayıt sayısı. */
  records: number;
  /** Dayandığı kayıtlar değişmedikçe aynı kalır, soru yinelenmez. */
  key: string;
  system: string; user: string; schema: object;
  accept(s: State, answer: unknown, ctx: Context): Change[];
}
interface Fact { at: number; text: string; projectId: Id | null }

const LONGEST = 110, FACTS = 10, OPEN_IDEAS = 3;
const DAY_ROW = 'ai:gun', statusRow = (id: Id) => `ai:durum:${id}`, ideaRow = (id: Id) => `ai:is:${id}`;

/** İşaretlenen, biten ve GitLab’dan okunan her şey. Kullanıcının yazdığı cümleler ayrı tutulur. */
function facts(s: State): Fact[] {
  const out: Fact[] = [];
  for (const { projectId, title, doneAt, ...t } of Object.values(s.tasks)) {
    for (const x of allSteps(t)) if (x.doneAt) out.push({ at: x.doneAt, text: `Adım bitti: ${x.title} (${title})`, projectId });
    if (doneAt) out.push({ at: doneAt, text: `İş bitti: ${title}`, projectId });
  }
  for (const w of Object.values(s.waits)) if (w.doneAt) out.push({ at: w.doneAt, text: `Yanıt geldi: ${w.title}`, projectId: w.projectId });
  for (const a of Object.values(s.activities)) if (a.kind === 'push' || a.kind === 'merge') out.push({ at: a.at, text: `GitLab: ${a.text}`, projectId: a.projectId });
  return out.sort((a, b) => a.at - b.at);
}
interface Written { at: number; text: string; from: string }
function written(s: State, p: Project): Written[] {
  const out: Written[] = p.note ? [{ ...p.note, from: 'Not' }] : [];
  for (const t of Object.values(s.tasks)) if (t.projectId === p.id && t.memo) out.push({ ...t.memo, from: 'Not' });
  return out.sort((a, b) => b.at - a.at);
}

const sentenceSchema = { type: 'object', properties: { cumle: { type: 'string' } }, required: ['cumle'], additionalProperties: false };
const RULES = 'Yalnız verilen kayıtları kullan. Sayı, neden ya da sonuç uydurma. Övgü, öğüt ve yorum yazma. Türkçe, sade ve kısa yaz: en çok 12 kelime. Yanıtı {"cumle": "…"} biçiminde ver.';

export function questions(s: State, allowed: Allowed, ctx: Context): Question[] {
  const all = facts(s), projects = activeProjects(s), { prompts } = allowed;
  return [
    ...(allowed.day ? [aboutDay(s, all, ctx, prompts)] : []),
    ...(allowed.status ? projects.map((p) => aboutProject(s, p, all, ctx, prompts)) : []),
    ...(allowed.tasks ? projects.map((p) => aboutIdeas(s, p, ctx, prompts)) : []),
  ].filter((q) => q !== null);
}
/** Yönergeler sabit kurallarla ve örnekle birlikte gider. */
const systemOf = {
  status: (prompts: Allowed['prompts']) => `${promptOf(prompts, 'status')} ${RULES}\nÖrnek: {"cumle": "Filtre düzeltildi, yük testi kaldı."}`,
  day: (prompts: Allowed['prompts']) => `${promptOf(prompts, 'day')} ${RULES}\nÖrnek: {"cumle": "Raporu bitirip iki ölçüm aldın."}`,
  ideas: (prompts: Allowed['prompts']) => `${promptOf(prompts, 'ideas')} Emin değilsen "is" alanını null yap. Yeni fikir üretme, sayı ve tarih ekleme. Türkçe yaz, en çok 7 kelime.\nÖrnek: {"is": "Kablo siparişini takip et", "kaynak": 2}`,
};
const ideaSchema = { type: 'object', properties: { is: { type: ['string', 'null'] }, kaynak: { type: 'integer' } }, required: ['is', 'kaynak'], additionalProperties: false };
/** Yönergesi değişen soru yeniden sorulur. */
const keyOf = (text: string, prompts: Allowed['prompts'], job: PromptId) => hash(isEdited(prompts, job) ? `${text}\n${promptOf(prompts, job)}` : text);

/** Kullanıcı son cümlesinden beri çalıştıysa, yazmadığı kısmı tek cümleyle tamamlar. */
function aboutProject(s: State, p: Project, all: Fact[], ctx: Context, prompts: Allowed['prompts']): Question | null {
  const last = written(s, p)[0], since = Math.max(ctx.now - 7 * 86_400_000, last?.at ?? 0);
  const recent = all.filter((f) => f.projectId === p.id && f.at > since);
  if (recent.length < 2) return null;
  const next = nextTask(s, p.id, ctx.today), upcoming = next && (nextStep(next)?.title ?? next.title);
  const user = [
    ...(last ? [`Son not: ${last.text}`] : []), 'Nottan sonra yapılanlar:', ...recent.slice(-FACTS).map((f) => `- ${f.text}`),
    ...(upcoming ? [`Sırada: ${upcoming}`] : []),
  ].join('\n');
  // Özet, dayandığı en yeni kaydın hemen ardına yazılır. Yeni bir iz düşünce kendiliğinden eskir.
  const at = recent.at(-1)!.at + 1;
  return {
    id: statusRow(p.id), job: 'status', records: recent.length, key: keyOf(user, prompts, 'status'), user, schema: sentenceSchema, system: systemOf.status(prompts),
    accept: (now, answer) => sentence(now, answer, user, (text) => ({ id: statusRow(p.id), projectId: p.id, kind: 'ai', text, url: null, at })),
  };
}

/** Son çalışılan günün özeti. Pazartesi günü cumayı anlatır. */
function aboutDay(s: State, all: Fact[], { today }: Context, prompts: Allowed['prompts']): Question | null {
  const past = all.filter((f) => f.at < instant(today) && f.at >= instant(addDays(today, -7)));
  const day = past.length ? dayAt(past.at(-1)!.at) : null, done = past.filter((f) => dayAt(f.at) === day);
  if (!day || done.length < 2) return null;
  const user = ['O gün yapılanlar:', ...done.slice(-FACTS).map((f) => `- ${s.projects[f.projectId ?? '']?.name ?? 'Projesiz'}: ${f.text}`)].join('\n');
  const name = day === addDays(today, -1) ? 'Dün' : dayName(day);
  return {
    id: DAY_ROW, job: 'day', records: done.length, key: keyOf(today + user, prompts, 'day'), user, schema: sentenceSchema, system: systemOf.day(prompts),
    accept: (now, answer, ctx) => sentence(now, answer, user, (text) => ({ id: DAY_ROW, projectId: null, kind: 'day', text: `${name}: ${text}`, url: null, at: ctx.now })),
  };
}

/** Yazılmış bir cümlede söz edilen ama listede olmayan iş. */
function aboutIdeas(s: State, p: Project, ctx: Context, prompts: Allowed['prompts']): Question | null {
  const idOf = (text: string) => `${ideaRow(p.id)}:${hash(text)}`, since = ctx.now - 14 * 86_400_000;
  const messages: Written[] = Object.values(s.messages).filter((m) => m.projectId === p.id && m.text).map((m) => ({ at: m.createdAt, text: m.text, from: 'Mesaj' }));
  const sources = [...written(s, p), ...messages].filter((w) => w.at > since && !s.suggestions[idOf(w.text)]).sort((a, b) => b.at - a.at).slice(0, 5);
  if (!sources.length || Object.values(s.suggestions).filter((x) => x.source === 'ai' && x.state === 'open').length >= OPEN_IDEAS) return null;
  const known = Object.values(s.tasks).filter((t) => t.projectId === p.id).map((t) => t.title);
  const user = [
    'Yazılanlar:', ...sources.map((w, i) => `${i + 1}. ${w.from}: ${clean(w.text, 300)}`),
    ...(known.length ? ['Listede zaten olan işler:', ...known.slice(-20).map((t) => `- ${t}`)] : []),
  ].join('\n');
  return {
    id: ideaRow(p.id), job: 'ideas', records: sources.length, key: keyOf(user, prompts, 'ideas'), user, schema: ideaSchema, system: systemOf.ideas(prompts),
    accept(now, answer, { now: createdAt }) {
      const { is, kaynak } = (answer ?? {}) as { is?: unknown; kaynak?: unknown }, source = sources[Number(kaynak) - 1];
      if (typeof is !== 'string' || !source || now.suggestions[idOf(source.text)] || !now.projects[p.id]) return [];
      const title = clean(is.replace(/["“”*`]/g, ''), 200).replace(/[.!…]+$/, '');
      if (title.length < 4 || title.length > 80 || !grounded(title, source.text) || !related(title, source.text)) return [];
      if (Object.values(now.tasks).some((t) => fold(t.title) === fold(title))) return [];
      const d = new Draft(now), quote = clean(source.text, 60);
      d.put('suggestions', {
        id: idOf(source.text), kind: 'task', source: 'ai', projectId: p.id, taskId: null, title,
        reason: `“${quote}${quote.length < clean(source.text).length ? '…' : ''}”`, due: null, link: null, steps: [], state: 'open', createdAt,
      });
      return d.changes();
    },
  };
}

/** “Örnekle dene”: yazılan örnek, okunan tek kayıtmış gibi sorulur. `read` hiçbir şey yazmaz, gösterilecek satırı döndürür. */
export function trialQuestion(job: 'status' | 'day' | 'ideas', sample: string, prompts: Partial<Prompts>) {
  const text = clean(sample, 300), idea = job === 'ideas';
  return {
    system: systemOf[job](prompts), schema: idea ? ideaSchema : sentenceSchema,
    user: idea ? `Yazılanlar:\n1. Not: ${text}` : `${job === 'day' ? 'O gün yapılanlar' : 'Nottan sonra yapılanlar'}:\n- ${text}`,
    read(raw: string): string | null {
      const answer = parseAnswer(raw) as { cumle?: unknown; is?: unknown } | string | null;
      if (!idea) return oneSentence(typeof answer === 'string' ? answer : answer?.cumle);
      return typeof answer === 'object' && answer && 'is' in answer ? (typeof answer.is === 'string' ? clean(answer.is, 120) : 'Öneri yok') : null;
    },
  };
}

function sentence(s: State, answer: unknown, source: string, row: (text: string) => State['activities'][string]): Change[] {
  const text = oneSentence(typeof answer === 'string' ? answer : (answer as { cumle?: unknown } | null)?.cumle);
  if (!text || !grounded(text, source)) return [];
  const d = new Draft(s), next = row(text);
  if (next.projectId && !s.projects[next.projectId]) return [];
  d.put('activities', next);
  return d.changes();
}

/** Modelin ham cevabı: istenen nesne ya da biçime uymadıysa düz metin. Düşünme metni atılır. */
export function parseAnswer(raw: string): unknown {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:\w+)?/g, '').trim();
  if (/<think>/i.test(text)) return null;
  const from = text.indexOf('{'), to = text.lastIndexOf('}');
  if (from === -1 || to < from) return text;
  try {
    return JSON.parse(text.slice(from, to + 1));
  } catch {
    return null;
  }
}
/** Modelin süsünü ve ikinci cümlesini atar. Kısa tek cümle kalmıyorsa boş döner. */
export function oneSentence(answer: unknown): string | null {
  if (typeof answer !== 'string') return null;
  let text = clean(answer.replace(/^[#>\-•\s]+/, '').replace(/\*\*|__|`/g, '')).replace(/^["“'«]+|["”'»]+$/g, '');
  text = text.split(/(?<=[.!?…])\s+(?=[\p{Lu}“"])/u)[0]!.trim();
  if (text.length < 4 || text.length > LONGEST || /yapay zek|dil modeli|üzgünüm|yardımcı olabilir/i.test(text)) return null;
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}

const numbers = (text: string) => (text.match(/\d+(?:[.,:]\d+)*/g) ?? []).map((n) => n.replace(',', '.'));
/** Kaynakta geçmeyen bir sayı uydurulmuş demektir. */
export function grounded(text: string, source: string) {
  const known = new Set(numbers(source));
  return numbers(text).every((n) => known.has(n));
}
const words = (text: string) => fold(text).match(/[\p{L}]{4,}/gu) ?? [];
/** Ekleri saymadan ortak bir sözcük arar: “teklifini” ile “Teklif” aynıdır. */
export function related(text: string, source: string) {
  const known = words(source);
  return words(text).some((w) => known.some((k) => { const n = Math.min(5, w.length, k.length); return w.slice(0, n) === k.slice(0, n); }));
}
function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** Bugün gösterilecek günün cümlesi. */
export function dayLine(s: State, today: Day): string | null {
  const row = s.activities[DAY_ROW];
  return row && dayAt(row.at) === today ? row.text : null;
}
/** Kapatılan bölümlerin yazdıklarını siler. */
export function tidy(s: State, allowed: Allowed): Change[] {
  const d = new Draft(s);
  for (const x of Object.values(s.activities)) if ((x.kind === 'ai' && !allowed.status) || (x.kind === 'day' && !allowed.day)) d.remove('activities', x.id);
  if (!allowed.tasks) for (const x of Object.values(s.suggestions)) if (x.source === 'ai' && x.state === 'open') d.remove('suggestions', x.id);
  return d.changes();
}
/** Kapatılan bölümlerin yazdığı satırların kimlikleri böyle başlar. */
export const closedRows = (allowed: Allowed) => [...(allowed.status ? [] : [statusRow('')]), ...(allowed.day ? [] : [DAY_ROW]), ...(allowed.tasks ? [] : [ideaRow('')])];
