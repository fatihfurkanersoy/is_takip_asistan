// Nottan görev çıkarma. Adayları yapay zekâ ya da notun kendi satırları verir, kullanıcı seçmeden hiçbiri eklenmez.
import { promptOf, type Prompts } from './ai-prompts.ts';
import { grounded, related } from './brief.ts';
import type { Day } from './dates.ts';
import type { NotePage, State } from './model.ts';
import { parseQuick } from './quick.ts';
import { clean, fold, listLines } from './text.ts';

/** Nottan çıkarılabilecek iş. */
export interface NoteTask {
  title: string; due: Day | null;
  /** Notta işi başkasının yapacağı yazıyorsa o kişi. */
  who: string | null;
  /** Dayandığı satır. */
  quote: string;
}
export interface NoteQuestion {
  system: string; user: string; schema: object;
  /** Sorudaki satır sayısı. */
  records: number;
  /** Cevap istenen biçimde değilse boş döner. */
  read(answer: unknown): NoteTask[] | null;
}

/** Notun kendi adı, yoksa toplantısınınki, yoksa ilk satırı. */
export const noteName = (s: State, n: NotePage) => n.title || (s.meetings[n.meetingId ?? '']?.title ?? shortened(clean(listLines(n.text)[0] ?? n.text)));
const shortened = (line: string) => (line.length > 80 ? `${line.slice(0, 80).replace(/\s+\S*$/, '')}…` : line);
/** En yeni gün önce. */
export const byNewest = (a: NotePage, b: NotePage) => b.day.localeCompare(a.day) || b.createdAt - a.createdAt;

/** Bir soruda gönderilen en uzun not parçası. */
const PART = 6000, LONG_LINE = 120;

/** Notun satırları. Uzun paragraf cümlelerine ayrılır. */
const lines = (text: string) => listLines(text).flatMap((l) => (l.length > LONG_LINE ? l.split(/(?<=[^\d\s][.!?…])\s+/) : [l])).filter(Boolean);
const tidyTitle = (text: string) => clean(text.replace(/["“”*`]/g, ''), 200).replace(/[.!…]+$/, '');
/** Projede bu adda iş varsa aday gösterilmez, eklenen iş yeniden sorulmaz. */
function fresh(s: State, note: NotePage) {
  const seen = new Set(Object.values(s.tasks).filter((t) => t.projectId === note.projectId).map((t) => fold(t.title)));
  return ({ title }: NoteTask) => !seen.has(fold(title)) && !!seen.add(fold(title));
}
/** Satırdaki gün, notun yazıldığı güne göre okunur. Saat yazılıysa cümle olduğu gibi kalır. */
function readLine(line: string, day: Day) {
  const q = parseQuick(line, { today: day, projects: [] });
  return { title: tidyTitle(q.start === null ? q.title : line), due: q.due ?? q.day };
}

/** Elle seçilecek adaylar: notun her satırı. */
export function noteLines(s: State, note: NotePage): NoteTask[] {
  return lines(note.text).map((quote) => ({ ...readLine(quote, note.day), who: null, quote })).filter((x) => x.title).filter(fresh(s, note));
}

const schema = {
  type: 'object', required: ['isler'], additionalProperties: false,
  properties: {
    isler: {
      type: 'array',
      items: {
        type: 'object', required: ['is', 'satir', 'kim'], additionalProperties: false,
        properties: { is: { type: 'string' }, satir: { type: 'integer' }, kim: { type: ['string', 'null'] } },
      },
    },
  },
};
const RULES = [
  'Yeni fikir üretme, sayı ve tarih ekleme. Her işe Türkçe, kısa bir ad ver (en çok 9 kelime) ve geçtiği satırın numarasını yaz.',
  'Satırda işi kimin yapacağı yazıyorsa adını “kim” alanına koy, yoksa null yap. İş yoksa boş liste ver.',
  'Örnek: {"isler": [{"is": "Fan eğrisini yeniden ölç", "satir": 2, "kim": null}, {"is": "Kablo siparişini ver", "satir": 5, "kim": "Eda"}]}',
].join('\n');

/** Modele sorulacaklar. Uzun not parçalara bölünür, satır numaraları sürer. */
export function noteQuestions(s: State, note: NotePage, prompts?: Partial<Prompts>): NoteQuestion[] {
  const all = lines(note.text), parts: string[][] = [[]];
  let size = 0;
  all.forEach((line, i) => {
    const row = `${i + 1}. ${line}`;
    if (size && size + row.length > PART) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1)!.push(row);
    size += row.length + 1;
  });
  const known = Object.values(s.tasks).filter((t) => t.projectId === note.projectId && !t.doneAt).slice(-20).map((t) => `- ${t.title}`);
  const isFresh = fresh(s, note), system = `${promptOf(prompts, 'notes')}\n${RULES}`;
  return parts.filter((p) => p.length).map((part) => ({
    system, schema, records: part.length, user: ['Not:', ...part, ...(known.length ? ['Listede zaten olan işler:', ...known] : [])].join('\n'),
    read(answer) {
      const found = (answer as { isler?: unknown } | null)?.isler;
      return Array.isArray(found) ? found.flatMap((x) => candidate(x, all, note) ?? []).filter(isFresh) : null;
    },
  }));
}
/** Modelin önerisi ancak gösterdiği satıra dayanıyorsa kabul edilir. */
function candidate(x: { is?: unknown; satir?: unknown; kim?: unknown } | null, all: string[], note: NotePage): NoteTask | null {
  const quote = all[Number(x?.satir) - 1];
  if (typeof x?.is !== 'string' || !quote) return null;
  const title = tidyTitle(x.is), who = typeof x.kim === 'string' ? clean(x.kim, 40) : '';
  if (title.length < 4 || title.length > 120 || !grounded(title, quote) || !related(title, quote)) return null;
  return { title, due: readLine(quote, note.day).due, who: who && fold(quote).includes(fold(who)) ? who : null, quote };
}
