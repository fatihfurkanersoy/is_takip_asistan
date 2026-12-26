// Günlük satırı oluşturmanın ortak yeri: komutlar da GitLab eşitlemesi de satırı buradan ekler.
import type { Context } from './commands.ts';
import type { Day } from './dates.ts';
import type { Draft, WorkEntry } from './model.ts';

export const top = (rows: { pos: number }[]) => Math.min(0, ...rows.map((r) => r.pos)) - 1;
export const bottom = (rows: { pos: number }[]) => Math.max(0, ...rows.map((r) => r.pos)) + 1;
export const worksOn = (d: Draft, day: Day) => d.all('workEntries').filter((e) => e.day === day);

export type WorkFields = Pick<WorkEntry, 'day' | 'title' | 'minutes'> & Partial<WorkEntry>;
/** Verilmeyen alanları boş olan yeni satır, günün sonunda. Taslağa yazmaz. */
export const newWork = (d: Draft, ctx: Context, fields: WorkFields): WorkEntry => ({
  id: ctx.id(), projectId: null, projectName: null, taskId: null, meetingId: null, meetingDay: null, link: null, note: '', markedAt: null, markedMinutes: null, source: null,
  pos: fields.pos ?? bottom(worksOn(d, fields.day)), createdAt: ctx.now, updatedAt: ctx.now, ...fields,
});
