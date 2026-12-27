// Chat’teki bir işi Asistan’ın kendi kaydına çevirir. Hiçbiri kendiliğinden çalışmaz: kullanıcının bastığı düğmenin komutunu kurar.
// Mesajın metni kayda kopyalanmaz. Göreve başlığı, nota özeti ve geldiği yer yazılır.
import { inviteDay, meetingsBetween, meetingSign } from '../calendar.ts';
import type { ChatSource, Command } from '../commands.ts';
import { clock, dayAt, type Day } from '../dates.ts';
import type { ChatLink, Id, Meeting, State, Task } from '../model.ts';
import { issueOf } from '../gitlab.ts';
import { slotOf } from '../plan.ts';
import { capitalize, clean, fold } from '../text.ts';
import { roomLabel } from './message.ts';
import type { Action, ActionKind, Post, Room } from './types.ts';
import type { ChatItem } from './view.ts';

/** Kayda dönüşecek şey: özetteki bir eylem ya da aramada bulunan tek mesaj. */
export type Takeable = Pick<Action, 'kind' | 'title' | 'when' | 'place' | 'summary' | 'at' | 'state' | 'column'> & Pick<ChatItem, 'ref' | 'version' | 'project'>;
export interface TakeForm { kind: ActionKind; title: string; projectId: Id | null; day: Day | null; start: number | null; duration: number; place: string; text: string }

/** Kaydın hangi güne, saate ve yere dayandığı. Kaynak değişirse bununla karşılaştırılır. */
export const sourceOf = (i: Pick<Takeable, 'when' | 'place' | 'state'>): ChatSource => {
  const w = i.state === 'unsure' ? null : i.when;
  return { day: w?.day ?? null, start: w?.start ?? null, end: w?.end ?? null, place: i.place };
};
/** Formun ilk hâli. Saati belli olmayan toplantıda saat boş gelir, süre yazmıyorsa tercihteki öneri konur. */
export function formOf(i: Takeable, kind: ActionKind, length: number, from: string): TakeForm {
  const w = i.state === 'unsure' ? null : i.when, due = kind === 'task' && i.column === 'news' ? null : (w?.day ?? null);
  return { kind, title: i.title, projectId: i.project, day: kind === 'note' ? dayAt(i.at) : due, start: w?.start ?? null, duration: w?.end && w.start !== null ? w.end - w.start : length, place: i.place ?? '', text: [i.summary, from].filter(Boolean).join('\n\n') };
}
export type Make = Extract<Command, { type: 'chat.accept' }>['make'];
export function makeOf(f: TakeForm, today: Day): Make {
  const title = clean(f.title, 200);
  if (f.kind === 'meeting') return { type: 'meeting.add', title, projectId: f.projectId, day: f.day!, start: f.start!, duration: f.duration, place: clean(f.place) || null };
  if (f.kind === 'note') return { type: 'note.add', title, projectId: f.projectId, day: f.day ?? today, text: f.text };
  // Tarihi olmayan iş, elle eklenen görev gibi haftanın sonuna konur ve gecikmez.
  return { type: 'task.add', title, projectId: f.projectId, ...slotOf(today, { own: f.day ?? undefined }) };
}
/** Formda eksik olan. Boşsa kaydedilir. */
export const lacks = (f: TakeForm) => (!clean(f.title) ? 'Başlık yaz.' : f.kind === 'note' && !f.projectId ? 'Notun konacağı projeyi seç.' : f.kind === 'meeting' && !f.day ? 'Gün seç.' : f.kind === 'meeting' && f.start === null ? 'Saat yaz.' : null);

/** Davetin takvimdeki hâli: hangi güne ve saate dokunulacağı onaydan önce görünür. `whole` tekrarlanan seridir. */
export function invited(s: State, link: ChatLink): { meeting: Meeting; day: Day; whole: boolean } | null {
  const meeting = link.kind === 'meeting' ? s.meetings[link.record] : undefined, day = meeting && inviteDay(meeting, link);
  return meeting && day ? { meeting, day, whole: !!meeting.repeat } : null;
}
/** Onaylanan kaydın ekranda görülen hâli. Seride ayrıca yalnız o günün mü, hepsinin mi değişeceği gider. */
const seenOf = (s: State, link: ChatLink, only?: boolean) => { const x = invited(s, link); return x ? { seen: meetingSign(x.meeting), ...(x.whole && only !== undefined && { only }) } : {}; };
export const dropOf = (s: State, i: Pick<Takeable, 'ref' | 'version'>, link: ChatLink, only?: boolean): Extract<Command, { type: 'chat.drop' }> => ({ type: 'chat.drop', ref: i.ref, version: i.version, ...seenOf(s, link, only) });
/** Kaynağa göre değişen alanlar. Kullanıcının verdiği ad ve proje durur. */
export function updateOf(s: State, i: Takeable, link: ChatLink, only?: boolean): Extract<Command, { type: 'chat.update' }> {
  const now = sourceOf(i);
  return {
    type: 'chat.update', ref: i.ref, version: i.version, source: now, ...seenOf(s, link, only), ...(now.day && now.day !== link.day && { day: now.day }),
    ...(link.kind === 'meeting' && { ...(now.start !== null && now.start !== link.start && { start: now.start }), ...(now.start !== null && now.end !== null && (now.end !== link.end || now.start !== link.start) && { duration: now.end - now.start }), ...(now.place && now.place !== link.place && { place: now.place }) }),
  };
}
/** “14:00–14:30, Oda 2” gibi: değişiklikte eski ile yeni yan yana yazılır. */
export const spotText = (s: ChatSource, day: (d: Day) => string) => [s.day && day(s.day), s.start === null ? null : clock(s.start) + (s.end === null ? '' : `–${clock(s.end)}`), s.place].filter(Boolean).join(' · ') || 'tarihsiz';

/** Bir adın karşılaştırmaya giren sözcükleri. */
const wordsOf = (text: string) => new Set(fold(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3));
/** Aynı saatteki toplantılar ve o gün adı benzeyenler. Yalnız uyarıdır, kendiliğinden birleştirilmez. */
export function clashesOf(s: State, f: Pick<TakeForm, 'day' | 'start' | 'duration' | 'title'>, except: Id | null = null): { busy: string[]; alike: string[] } {
  if (!f.day) return { busy: [], alike: [] };
  const words = wordsOf(f.title), busy: string[] = [], alike: string[] = [];
  for (const m of meetingsBetween(s, f.day, f.day)) {
    if (m.id === except) continue;
    const name = `${clock(m.start)} ${m.title}`, same = [...wordsOf(m.title)].filter((w) => words.has(w)).length;
    if (f.start !== null && m.start < f.start + f.duration && f.start < m.start + m.duration) busy.push(name);
    else if (same && same >= Math.min(2, words.size)) alike.push(name);
  }
  return { busy, alike };
}

/**
 * Konuşmanın bağlanabileceği açık görevler, en yakını önce: numarası geçen GitLab işinin görevleri, sonra adı benzeyenler, sonra aynı projedekiler.
 * `near` gerçekten yakın görünenlerdir, yalnız haber verilir. Seçimi hep kullanıcı yapar.
 */
export function tasksFor(s: State, i: Pick<Takeable, 'title' | 'summary' | 'project'>): { task: Task; near: boolean }[] {
  const numbers = new Set([...`${i.title} ${i.summary}`.matchAll(/#(\d+)/g)].map((m) => Number(m[1]))), words = wordsOf(i.title);
  return Object.values(s.tasks).filter((t) => !t.doneAt).map((task) => {
    const link = issueOf(task, s.sections), own = wordsOf(task.title), same = [...own].filter((w) => words.has(w)).length, numbered = !!link && numbers.has(link.iid), alike = same > 0 && same >= Math.min(2, own.size, words.size);
    return { task, near: numbered || alike, rank: Number(numbered) * 100 + same * 10 + Number(!!task.projectId && task.projectId === i.project) };
  }).sort((a, b) => b.rank - a.rank || b.task.createdAt - a.task.createdAt).map(({ task, near }) => ({ task, near }));
}
/** Yapay zekânın seçmediği bir mesaj da alınabilir: başlığı ilk cümlesidir, kullanıcı formda düzeltir. */
export function takePost(p: Post, room: Pick<Room, 'kind' | 'name'>, alias: string | null, spot: Pick<ChatItem, 'ref' | 'version' | 'project'>): Takeable {
  const said = clean(p.text.replace(/@[\p{L}\p{N}._-]+[,:]?\s*/gu, '')), cut = said.search(/(?<=[^\d\s][.!?])\s/), line = cut > 0 ? said.slice(0, cut) : said, short = line.length > 90 ? `${line.slice(0, 88).replace(/\s+\S*$/, '')}…` : line;
  return { ...spot, kind: 'task', column: 'mine', state: 'open', title: capitalize(short.replace(/[.\s]+$/, '')) || p.files[0]?.name || roomLabel(room, alias ?? undefined), when: null, place: null, summary: p.files.map((f) => f.name).join(', '), at: p.at };
}
