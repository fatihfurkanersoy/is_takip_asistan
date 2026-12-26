// Çalışma günlüğünün istatistikleri. Mesaisi bilinmeyen günün işleri toplamda durur, net mesaiyle karşılaştırılmaz.
import { addDays, SATURDAY, weekday, weekOf, type Day } from './dates.ts';
import type { Id, State, WorkEntry } from './model.ts';
import { fold } from './text.ts';
import { sumOf, unknownIn, waitingOf, workProject, type DayWork, type Waiting } from './work.ts';

/** Kullanıcının normal çalışma düzeni. Günler pazartesiden başlayan sıra numaralarıdır: “01234”. */
export interface Norm {
  /** Bir günün normal süresi. Sıfırken düzen belirlenmemiştir. */
  minutes: number; days: string;
  /** Cumartesinin kendi süresi. Cumartesi `days` içindeyse kullanılır. */
  saturday: number;
}

export interface ProjectShare {
  /** Projesiz işlerde ikisi de boştur. Silinmiş projenin yalnız adı kalır. */
  id: Id | null; name: string | null;
  minutes: number; works: number; unknown: number;
}
export interface Job { title: string; projectId: Id | null; projectName: string | null; minutes: number; days: number }
export interface WorkStats {
  known: number; works: number; unknown: number;
  /** Net mesaisi bilinen günler ve toplamı. */
  net: number; netDays: number;
  /** Günlerin eksikleri ve fazlaları ayrı toplanır: fazla yazılan gün, eksik kalanı kapatmaz. */
  missing: number; over: number;
  /** İşi yazılmış ama mesaisi tamamlanmamış günler. */
  noHours: number; leave: number; holiday: number;
  projects: ProjectShare[]; jobs: Job[]; waiting: Waiting; marked: number;
}

const byMinutes = (a: { minutes: number }, b: { minutes: number }) => b.minutes - a.minutes;
const projectKey = (e: WorkEntry) => e.projectId ?? (e.projectName ? `ad:${e.projectName}` : '');

/** Aynı görevin günleri tek iştir. Görevi başka olan ya da hiç olmayan satır, yalnız adı ve projesi birebir aynıysa onunla sayılır. */
function jobsOf(s: State, entries: readonly WorkEntry[]): Job[] {
  const groups = new Map<string, WorkEntry[]>();
  for (const e of entries) {
    const named = `ad:${fold(e.title)}|${projectKey(e)}`, own = e.taskId ? `iş:${e.taskId}` : named;
    const mine = groups.get(own), alike = groups.get(named), group = mine ?? alike ?? [];
    group.push(e);
    // Satırın görevi bir kümede, adı başka kümedeyse ikisi aynı iştir.
    if (mine && alike && mine !== alike) {
      mine.push(...alike);
      for (const [key, list] of groups) if (list === alike) groups.set(key, mine);
    }
    groups.set(own, group).set(named, group);
  }
  return [...new Set(groups.values())].map((all) => {
    const last = all.reduce((x, y) => (y.day > x.day ? y : x));
    return { title: last.title, projectId: last.projectId, projectName: workProject(s, last), minutes: sumOf(all), days: new Set(all.map((e) => e.day)).size };
  }).filter((j) => j.minutes).sort((a, b) => byMinutes(a, b) || a.title.localeCompare(b.title, 'tr'));
}

/** `isLoose`: tiki GitLab’a girildi demek olmayan, işe bağlanmamış satır. Tiklendiyse girilenlere de bekleyenlere de sayılmaz. */
export function workStats(s: State, days: readonly DayWork[], isLoose: (e: WorkEntry) => boolean = () => false): WorkStats {
  const entries = days.flatMap((w) => w.entries), compared = days.filter((w) => w.left !== null), counted = entries.filter((e) => e.markedAt === null || !isLoose(e));
  const kinds = (kind: string) => days.filter((w) => w.hours?.kind === kind).length;
  const projects = [...Map.groupBy(entries, projectKey).values()].map((all): ProjectShare => {
    const { projectId: id } = all[0]!;
    return { id, name: workProject(s, all[0]!), minutes: sumOf(all), works: all.length, unknown: unknownIn(all) };
  });
  return {
    known: sumOf(entries), works: entries.length, unknown: unknownIn(entries),
    net: compared.reduce((sum, w) => sum + w.net!, 0), netDays: compared.length,
    missing: compared.reduce((sum, w) => sum + Math.max(0, w.left!), 0), over: compared.reduce((sum, w) => sum + Math.max(0, -w.left!), 0),
    noHours: days.filter((w) => w.net === null && w.entries.length && !['leave', 'holiday'].includes(w.hours?.kind ?? '')).length,
    leave: kinds('leave'), holiday: kinds('holiday'),
    // Projesiz işler hep listededir, en sonda durur.
    projects: projects.sort((a, b) => Number(!a.name) - Number(!b.name) || byMinutes(a, b)),
    jobs: jobsOf(s, entries), waiting: waitingOf(counted), marked: sumOf(counted.filter((e) => e.markedAt !== null && e.markedMinutes === e.minutes)),
  };
}

const normalOf = (day: Day, { minutes, days, saturday }: Norm) => (!days.includes(String(weekday(day))) ? 0 : weekday(day) === SATURDAY ? saturday : minutes);
/** Normal düzeni aşan net mesai. Çalışma günü sayılmayan günün mesaisinin tamamı fazladır. Düzen belirlenmediyse hesaplanmaz. */
export function overtime(days: readonly DayWork[], norm: Norm): number | null {
  if (!norm.minutes) return null;
  return days.reduce((sum, w) => sum + (w.net === null ? 0 : Math.max(0, w.net - normalOf(w.day, norm))), 0);
}

export type Unit = 'day' | 'week' | 'month';
export interface Bucket {
  key: Day; from: Day; to: Day; known: number; net: number | null;
  /** Mesaisi bilinmeyen günlerin süresi. `known` içindedir, net mesaiyle karşılaştırılmaz. */
  loose: number;
  days: DayWork[];
}
/** Günlerin toplamları, eskiden yeniye. Hafta ve ayın yalnız verilen günleri sayılır. */
export function buckets(days: readonly DayWork[], unit: Unit): Bucket[] {
  const start = (day: Day) => (unit === 'day' ? day : unit === 'week' ? weekOf(day) : `${day.slice(0, 7)}-01`);
  const groups = Map.groupBy([...days].sort((a, b) => a.day.localeCompare(b.day)), (w) => start(w.day));
  return [...groups].map(([key, list]) => {
    const nets = list.filter((w) => w.net !== null), total = (all: readonly DayWork[]) => all.reduce((sum, w) => sum + w.known, 0), known = total(list);
    return { key, from: list[0]!.day, to: list.at(-1)!.day, known, net: nets.length ? nets.reduce((sum, w) => sum + w.net!, 0) : null, loose: known - total(nets), days: list };
  });
}
/** Grafiğin çizgileri: yuvarlak saatler, en çok dört aralık. Süreler dakikadır. */
export function axisOf(most: number): { step: number; top: number } {
  const hours = most / 60, step = [1, 2, 3, 4, 6, 8, 10, 15, 20, 25, 40, 50, 75, 100, 150, 200, 250].find((n) => n * 4 >= hours) ?? Math.ceil(hours / 400) * 100;
  return { step: step * 60, top: Math.max(1, Math.ceil(hours / step)) * step * 60 };
}
/** Yoğunluk haritasının basamakları: kayıt yok, üç, altı ve dokuz saate kadar, dokuz saat ve üstü. */
export const levelOf = (minutes: number) => (minutes <= 0 ? 0 : minutes < 180 ? 1 : minutes < 360 ? 2 : minutes < 540 ? 3 : 4);
/** Yılın haftaları, sütun sütun: pazartesiden pazara. Yılın dışında kalan gün boştur. */
export function yearGrid(year: number): (Day | null)[][] {
  const first = `${year}-01-01`, last = `${year}-12-31`, out: (Day | null)[][] = [];
  for (let monday = weekOf(first); monday <= last; monday = addDays(monday, 7)) {
    out.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((day) => (day < first || day > last ? null : day)));
  }
  return out;
}
