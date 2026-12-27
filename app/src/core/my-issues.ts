// Kullanıcının kendi GitLab işleri. Planım’daki “Issues” ile Takvim’deki teslimler aynı listeden gelir.
// Yalnız gösterir: görev, öneri ya da süre üretmez. GitLab sekmesinin kişi ve etiket seçimlerine de bakmaz.
import { followsIssue, issueOf, keysIn, linkKey, projectOfIssue, splitTitle } from './gitlab.ts';
import { addDays, type Day } from './dates.ts';
import { byPos, type Id, type State, type Task } from './model.ts';
import { dueBetween, shelved } from './plan.ts';
import { byDue, type Team, type TeamIssue } from './team.ts';
import { capitalize } from './text.ts';

/** Teslimin Planım’da ve Takvim’deki rengi. */
export const dueTone = (due: Day | null, today: Day) => (!due ? 'none' : due < today ? 'late' : due === today ? 'today' : 'later');

export interface MyIssue {
  issue: TeamIssue;
  /** Bana atanmamış, yalnız `@` ile anılmışım. */
  mention: boolean;
  /** Kullanıcının projesi. Hangisi olduğu bilinmiyorsa null. */
  projectId: Id | null;
  /** Bu işin açık görevleri: doğrudan bağlı olanlar ile bu işe bağlı başlığın altındakiler. */
  tasks: Task[];
}

/**
 * Son güne göre tek liste: gecikenler, bugün, ileri tarihler ve en sonda tarihsizler. Aynı günde ve tarihsizlerde önce bana atananlar, sonra yalnız anıldıklarım gelir.
 * Kimliğim doğrulanamadıysa liste boştur. Kapalı ve tamamlanmış iş zaten ekip bilgisinde yoktur.
 */
export function myIssues(s: State, team: Team, server: string): MyIssue[] {
  const { me, project } = team, keysOf = keysIn(s, server, project), projects = Object.values(s.projects), tasks = Object.values(s.tasks).sort(byPos);
  if (me === null) return [];
  const own = Map.groupBy(tasks.filter((t) => !t.doneAt && issueOf(t, s.sections)), (t) => linkKey(issueOf(t, s.sections)!));
  // Kullanıcının seçtiği proje, başlıktan ve etiketten okunandan önce gelir. Sonra yazılan öncekini ezer.
  const placed = new Map<string, Id>(), done = tasks.filter((t) => t.doneAt), open = tasks.filter((t) => !t.doneAt);
  for (const x of [...Object.values(s.suggestions), ...done, ...Object.values(s.sections), ...open]) if (x.link && x.projectId) placed.set(linkKey(x.link), x.projectId);
  const whole = (issue: TeamIssue): MyIssue => {
    const mention = !issue.assigned.includes(me), keys = keysOf(issue.iid), known = keys.map((k) => placed.get(k)).find((id) => id !== undefined);
    return { issue, mention, projectId: known ?? projectOfIssue(projects, issue.title, issue.labels)?.id ?? null, tasks: keys.flatMap((k) => own.get(k) ?? []) };
  };
  return team.issues.filter((i) => i.assigned.includes(me) || i.mentioned.includes(me)).map(whole)
    .sort((x, y) => (x.issue.due === y.issue.due && Number(x.mention) - Number(y.mention)) || byDue(x.issue, y.issue));
}

/** Takvim hücresine sığan ad: baştaki “GENEL |” gibi büyük harfli kısa kod düşer. İşin rengi ve numarası zaten yanındadır. */
export function shortTitle(title: string): string {
  const { prefix, rest } = splitTitle(title);
  return prefix && /^[\p{Lu}\p{N} ._/-]{1,12}$/u.test(prefix) ? capitalize(rest) : title;
}

/** Takvimdeki tek teslim: GitLab’daki işin ya da Asistan’daki görevin son günü. */
export interface Delivery {
  id: string; day: Day;
  /** Boşsa teslim yalnız görevindir. */
  mine: MyIssue | null;
  /** İşin aynı gün biten ve son günü olmayan görevleri ya da görevin kendisi. */
  tasks: Task[];
}
/**
 * İki gün arasındaki teslimler, tarih sırasıyla; aynı günde önce GitLab işleri. İşin tarihini izleyen görev hep işiyle birliktedir: iki okuma arasında tarih değişse de teslim çoğalmaz.
 * İşe bağlı görev aynı gün bitiyorsa ortak teslim bir kez sayılır, başka gün bitiyorsa ikisi de kendi gününde durur. Son günü olmayan göreve işinden ulaşılır. Adı benzeyenler birleşmez.
 */
export function deliveries(s: State, mine: readonly MyIssue[], from: Day, to: Day): Delivery[] {
  const local = dueBetween(s, from, to), shared = new Set<Id>(), out: Delivery[] = [];
  for (const m of mine) {
    const day = m.issue.due, tasks = m.tasks.filter((t) => !shelved(s, t.projectId) && (followsIssue(t) || (t.due ?? day) === day));
    if (day) for (const t of tasks) shared.add(t.id);
    if (day && day >= from && day <= to) out.push({ id: `gl:${m.issue.iid}`, day, mine: m, tasks });
  }
  for (const t of local) if (!shared.has(t.id)) out.push(alone(t));
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
const alone = (t: Task): Delivery => ({ id: t.id, day: t.due!, mine: null, tasks: [t] });
/**
 * Seçili günün altında duranlar: o gün bitenler, bugünde ayrıca son günü geçmiş görevler, en eskisi başta.
 * Geciken görev, işi kendi ayının listesinde dursa da burada kendi adıyla görünür.
 */
export const dayDeliveries = (s: State, mine: readonly MyIssue[], day: Day, today: Day): Delivery[] =>
  [...(day === today ? dueBetween(s, '', addDays(today, -1)).map(alone) : []), ...deliveries(s, mine, day, day)];
