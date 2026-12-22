import { addDays, clock, dayAt, dayShort, diffDays, fmtDay, instant, type Day } from './dates.ts';
import { meetingsBetween, meetingsOn, type Occurrence } from './calendar.ts';
import type { Id, State } from './model.ts';

export interface Reminder {
  /** Toplantı, gün ve saat aynı kaldıkça değişmez. Her anahtar için bir kez uyarılır. */
  key: string;
  id: Id; title: string; projectId: Id | null; day: Day; start: number; duration: number; place: string | null;
  /** Başlamasına kalan dakika. Başladıysa sıfır ya da eksi. */
  left: number;
}
export const reminderKey = (m: Pick<Occurrence, 'id' | 'day' | 'start'>) => `${m.id}/${m.day}/${m.start}`;

export function dueReminders(s: State, now: number, sent: ReadonlySet<string>, lead: number): Reminder[] {
  const from = addDays(dayAt(now), -1), to = dayAt(now + lead * 60_000);
  return meetingsBetween(s, from, to).flatMap((m) => {
    const startsAt = instant(m.day, m.start), left = Math.ceil((startsAt - now) / 60_000), key = reminderKey(m);
    const over = now >= startsAt + m.duration * 60_000;
    // Başladıktan sonra elle girilen toplantı için uyarı çıkarılmaz.
    if (left > lead || over || m.createdAt > startsAt || sent.has(key)) return [];
    return [{ key, id: m.id, title: m.title, projectId: m.projectId, day: m.day, start: m.start, duration: m.duration, place: m.place, left }];
  });
}

export function nextMeeting(s: State, now: number, within = 60): Occurrence | undefined {
  const today = dayAt(now);
  for (let i = 0; i <= within; i++) {
    const hit = meetingsOn(s, addDays(today, i)).find((m) => instant(m.day, m.start) > now);
    if (hit) return hit;
  }
  return undefined;
}

/** Tepsi simgesinin ipucu ve menüsü için tek satır: “14:00 CAN test sonuçları”. */
export function nextMeetingLine(s: State, now: number): string | null {
  const m = nextMeeting(s, now);
  if (!m) return null;
  const gap = diffDays(dayAt(now), m.day);
  const day = gap === 0 ? '' : gap === 1 ? 'Yarın ' : gap < 7 ? `${dayShort(m.day)} ` : `${fmtDay(m.day)} `;
  return `${day}${clock(m.start)} ${m.title}`;
}
