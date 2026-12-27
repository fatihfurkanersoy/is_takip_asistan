import type { Day } from './dates.ts';

export type Id = string;
export interface Note { text: string; at: number }

/** Proje simgeleri ve adları, seçicideki sırayla: motorlar, işlemciler ve kartlar, diğerleri. */
export const ICON_NAMES = {
  turbine: 'Türbin', jet: 'Türbinli motor', piston: 'Piston', engine: 'Motor', radial: 'Yıldız motor', propeller: 'Pervane', turbo: 'Turbo',
  injector: 'Enjektör', sparkplug: 'Buji', flame: 'Yanma', fuel: 'Yakıt', heat: 'Sıcaklık', gauge: 'Gösterge', plane: 'Uçak',
  chip: 'İşlemci', cores: 'Çok çekirdekli işlemci', family: 'İşlemci ailesi', mcu: 'Mikrodenetleyici', fpga: 'FPGA', board: 'Elektronik kart', code: 'Yazılım',
  battery: 'Batarya', bolt: 'Elektrik', plug: 'Fiş', radio: 'Anten', wave: 'Sinyal', screen: 'Ekran', car: 'Araç', layers: 'Katmanlar', cube: 'Kutu', book: 'Kitap', home: 'Ev',
} as const;
export type ProjectIcon = keyof typeof ICON_NAMES;
export const ICONS = Object.keys(ICON_NAMES) as ProjectIcon[];
/** İlk altısı onaylanan tasarımdan. Yan yana durduklarında da birbirinden ayrılırlar. */
export const COLORS = ['#ff7b61', '#ffd052', '#aa8aff', '#41d9ee', '#fc75d5', '#94dc58', '#4f8dff', '#d9b896'] as const;

export interface Project {
  id: Id; name: string; color: string; icon: ProjectIcon; pos: number;
  /** Kullanıcının kendi yazdığı “Kaldığın yer”. */
  note: Note | null;
  /** GitLab’daki proje etiketleri ve kod depoları. */
  labels: string[]; repos: string[]; wiki: string | null;
  archivedAt: number | null; createdAt: number;
}
export interface Section {
  id: Id; projectId: Id; title: string; pos: number;
  /** Başlığın GitLab işi. Altındaki görevler bu işin parçası sayılır. */
  link: IssueLink | null;
}

export interface Step { id: Id; title: string; doneAt: number | null }
export interface StepGroup { id: Id; title: string; items: Step[] }
export interface IssueLink {
  project: string; iid: number; url: string; state: 'opened' | 'closed';
  /** GitLab’daki son gün. Görevin kendi son günü elle değiştirilebilir. */
  due: Day | null;
  /** GitLab’a girilen ve planlanan süre, saniye. */
  spent: number; estimate: number;
  /** GitLab’daki son değişiklik. 1.1.0’ın kaydettiği bağlantılarda bulunmaz. */
  at?: number;
  /** İşin adı ile ürün, platform ve tür etiketleri. Okunduktan sonra bilinir. */
  title?: string; labels?: string[];
}
export interface Task {
  id: Id; projectId: Id | null; sectionId: Id | null; title: string;
  /** Planlanan haftanın pazartesisi. Boşsa iş yalnız projede durur. */
  week: Day | null; day: Day | null; due: Day | null;
  /** Son günün Asistan’da belirlendiği ya da kaldırıldığı an. Boşsa son gün, bağlı işin GitLab’daki teslimini izler. */
  dueSetAt: number | null;
  /** Kullanıcı tarih vermeden ekledi: Asistan’ın koyduğu gün. İşi haftada tutar, son gün sayılmaz ve gecikme saydırmaz. Kullanıcı bir gün ya da son gün verince boşalır. */
  autoDue: Day | null;
  doneAt: number | null; pos: number; memo: Note | null; steps: StepGroup[]; link: IssueLink | null;
  /** Kullanıcının bu görevden kaldırdığı ya da istemediği GitLab işleri, `linkKey` biçiminde. Kendiliğinden bağlanmaz, bir daha sorulmaz. */
  declined: string[] | null;
  createdAt: number;
}
export interface Wait { id: Id; projectId: Id | null; title: string; since: number; doneAt: number | null }

export type Repeat = 'weekdays' | 'weekly' | 'biweekly' | 'monthly';
export interface Meeting {
  id: Id; projectId: Id | null; title: string; day: Day; start: number; duration: number;
  repeat: Repeat | null; until: Day | null; skips: Day[];
  /** Oda, bina ya da görüntülü görüşmenin adı. */
  place: string | null;
  /** “Katıldım” denen günler. 1.2.0’dan kalan kayıtlarda boştur. */
  attended: Day[] | null;
  createdAt: number;
}
/** Çok satırlı not. Toplantıya ya da doğrudan projeye yazılır. */
export interface NotePage {
  id: Id; projectId: Id | null; meetingId: Id | null; day: Day;
  /** Toplantı notunda boş durur, toplantının adı gösterilir. */
  title: string; text: string; createdAt: number;
}
/** Rocket.Chat’ten elle saklanan mesaj. */
export interface Message {
  id: Id; projectId: Id; text: string; author: string; day: Day; ref: string | null;
  /** Metni hangi Rocket.Chat hesabının anahtarıyla okunduysa onun kimliği. Elle yazılmış ve eski kayıtlarda boştur, tahmin edilmez. */
  reader: Id | null;
  createdAt: number;
}

export interface Suggestion {
  id: Id; kind: 'task' | 'done'; source: 'gitlab' | 'ai'; projectId: Id | null; taskId: Id | null;
  title: string; reason: string; due: Day | null; link: IssueLink | null; steps: StepGroup[];
  state: 'open' | 'taken' | 'skipped'; createdAt: number;
}
/** Dışarıdan okunan hareket. Kullanıcının yazdığı metnin yerine geçmez, yanında gösterilir. */
export interface Activity {
  id: Id; projectId: Id | null; kind: 'push' | 'merge' | 'issue' | 'ai' | 'day'; text: string; url: string | null; at: number;
}
export type DayKind = 'work' | 'leave' | 'holiday';
/** Günün mesaisi. Kimliği günün kendisidir, bir günün en çok bir mesaisi olur. */
export interface WorkDay {
  id: Day; kind: DayKind;
  /** Giriş ve çıkış, gece yarısından beri dakika. Yazılmadıysa boştur, tahmin edilmez. İzinde ve tatilde de silinmez. */
  start: number | null; end: number | null;
  /** Toplam mola, dakika. */
  rest: number | null;
  updatedAt: number;
}
/** Çalışmanın GitLab’daki işi. İşin durumu ve süresi GitLab’ın bilgisidir, burada tutulmaz. */
export type WorkLink = Pick<IssueLink, 'project' | 'iid' | 'url'>;
/**
 * Satırın GitLab’daki karşılığı: sunucu, süre kayıtlarının numaraları, oradaki gün ve satırın payına düşen dakika.
 * Aynı numara iki satırda durursa o kayıt ikisini birlikte karşılar, dakikalar paylarıdır. Numarası olmayan kaynak, karşılığı bulunamamış işarettir.
 */
export interface SharedTime { total: number; was: number; at: number }
export interface WorkSource {
  site: string; ids: number[]; day: Day; minutes: number;
  /** Kayıtların projesi, sahibi ve işi. 1.10.0’a kadar alınanlarda yoktur, ilk okumada dolar. */
  scope?: string; iid?: number;
  /** Satır Asistan’da yazıldı, karşılığı sonradan bulundu ya da buradan gönderildi. Boşsa satır GitLab’dan geldi. */
  own?: true;
  /** İşaretli satırın karşılığı tam okumada bulunamadı. */
  gone?: true;
  /** Karşılığı başka bir günde, ikisinin aynı çalışma olduğunu kullanıcı söyledi. 1.11.0’dan kalan bağdır, artık kurulmaz. */
  late?: true;
  /** Silinip yeniden yazılırken ikinci adım başarısız oldu. */
  half?: true;
  /** “Böyle kalsın” denen fark (`signOf`). Süreler değişince yeniden sorulur. */
  calm?: string;
  /**
   * Birkaç satırın ortak kaydı değişti ve hangisine kaç dakika düştüğü bilinmiyor. `total` GitLab’daki toplam, `was` öncekidir.
   * Satırların payları (`minutes`) ile dağıtılmamış kalanın toplamı hep `total`dır.
   */
  pool?: SharedTime;
  /** GitLab’da süresi değişti ya da kaydı silindi (`gone`): oradaki önceki süre ve bunun görüldüğü an. */
  was?: { minutes: number; at: number };
}
/** Çalışma günlüğünün bir satırı: bir günde yapılan iş. Görevi silinse de satır ve süresi durur. */
export interface WorkEntry {
  id: Id; day: Day;
  /** Görevden gelse de kendi metnidir, birini değiştirmek öbürünü değiştirmez. */
  title: string;
  /** Harcanan süre, dakika. Boşsa bilinmiyor demektir, sıfır sayılmaz. */
  minutes: number | null;
  projectId: Id | null;
  /** Projenin yazıldığı günkü adı. Proje silinince günlükte bu görünür. */
  projectName: string | null;
  /** Bir görevin bir günde en çok bir satırı olur. */
  taskId: Id | null;
  /** Toplantıdan gelen satırın toplantısı ve o toplantının günü. Aynı gün ikinci kez yazılmaz. */
  meetingId: Id | null; meetingDay: Day | null;
  link: WorkLink | null; note: string;
  /** “Bu çalışmayı GitLab’a girdim” dendiği an ve o andaki süre. Kullanıcının beyanıdır; GitLab’dan alınan satırda kendiliğinden dolar. */
  markedAt: number | null; markedMinutes: number | null;
  /** GitLab’daki karşılığı bilinmeyen satırda boştur. İşareti kaldırılmış ama GitLab’da kaydı duran satırda doludur. */
  source: WorkSource | null;
  pos: number; createdAt: number; updatedAt: number;
}
/** Günlükten gizlenen satır. Günlüğün hiçbir hesabına girmez, GitLab’daki karşılığı yeniden eklenmesin diye durur. Bağları denetlenmez, geri konurken bakılır. */
export interface HiddenWork extends WorkEntry { hiddenAt: number }
/** GitLab’daki bir süre kaydımın bu bilgisayardaki kopyası. Eşitleme yazar, sunucuda silinince silinir. */
export interface TimeLog {
  /** Sunucu ve kaydın numarası: “git.sirket/512”. */
  id: Id; site: string; no: number;
  /** Projesi ve sahibi. Başka hesabın ya da projenin kopyası tutulmaz. */
  scope: string;
  day: Day; iid: number; url: string;
  /** İşin adı ve etiketleri. */
  title: string; labels: string[];
  /** Eksi kayıt düzeltmedir. */
  seconds: number; summary: string;
  /** Hangi satıra ait olduğu bilinemedi: sorulacak satırlar. */
  ask: Id[] | null;
  /** Kullanıcı bu kaydı olduğu gibi bıraktı, artık sayılmaz. */
  leftAt: number | null;
}
/**
 * Rocket.Chat’teki bir işin kullanıcının onayladığı kaydı. Kimliği hesap, oda, konuşma ve eylemdendir: aynı iş ikinci kez eklenmez.
 * Mesaj metni taşımaz. Gün, saat ve yer kaynağın onaylandığı andaki hâlidir, sonraki değişiklik bunlarla karşılaştırılır.
 */
export interface ChatLink {
  id: Id; kind: 'task' | 'meeting' | 'note'; record: Id;
  day: Day | null; start: number | null; end: number | null; place: string | null;
  /** Toplantının takvimdeki günü. Seri olduysa ya da taşındıysa hangi tekrarın bu davet olduğu bundan bilinir. */
  spot: Day | null;
  /** Onaylanan mesajların sürümü. */
  version: string;
  /** İptal edildiği hâlde kullanıcının kaydı tuttuğu an. */
  keptAt: number | null; createdAt: number;
}
export interface AppRow { id: 'app'; focus: Id | null }

export interface Tables {
  projects: Project; sections: Section; tasks: Task; waits: Wait; meetings: Meeting; messages: Message;
  notes: NotePage; suggestions: Suggestion; activities: Activity; workDays: WorkDay; workEntries: WorkEntry;
  hiddenWorks: HiddenWork; timeLogs: TimeLog; chatLinks: ChatLink; app: AppRow;
}
export type TableName = keyof Tables;
export type State = { readonly [K in TableName]: Readonly<Record<Id, Tables[K]>> };

/** Sütun türleri: veritabanı şeması buradan üretilir. Soru işareti boş kalabilir demektir. */
type ColumnType = 'text' | 'text?' | 'int' | 'int?' | 'real' | 'json' | 'json?';
const WORK = {
  id: 'text', day: 'text', title: 'text', minutes: 'int?', projectId: 'text?', projectName: 'text?', taskId: 'text?', meetingId: 'text?', meetingDay: 'text?',
  link: 'json?', note: 'text', markedAt: 'int?', markedMinutes: 'int?', source: 'json?', pos: 'real', createdAt: 'int', updatedAt: 'int',
} as const;
export const TABLES: { readonly [K in TableName]: Readonly<Record<keyof Tables[K], ColumnType>> } = {
  projects: {
    id: 'text', name: 'text', color: 'text', icon: 'text', pos: 'real', note: 'json?', labels: 'json', repos: 'json',
    wiki: 'text?', archivedAt: 'int?', createdAt: 'int',
  },
  sections: { id: 'text', projectId: 'text', title: 'text', pos: 'real', link: 'json?' },
  tasks: {
    id: 'text', projectId: 'text?', sectionId: 'text?', title: 'text', week: 'text?', day: 'text?', due: 'text?', dueSetAt: 'int?', autoDue: 'text?',
    doneAt: 'int?', pos: 'real', memo: 'json?', steps: 'json', link: 'json?', declined: 'json?', createdAt: 'int',
  },
  waits: { id: 'text', projectId: 'text?', title: 'text', since: 'int', doneAt: 'int?' },
  meetings: {
    id: 'text', projectId: 'text?', title: 'text', day: 'text', start: 'int', duration: 'int', repeat: 'text?',
    until: 'text?', skips: 'json', place: 'text?', attended: 'json?', createdAt: 'int',
  },
  messages: { id: 'text', projectId: 'text', text: 'text', author: 'text', day: 'text', ref: 'text?', reader: 'text?', createdAt: 'int' },
  notes: { id: 'text', projectId: 'text?', meetingId: 'text?', day: 'text', title: 'text', text: 'text', createdAt: 'int' },
  suggestions: {
    id: 'text', kind: 'text', source: 'text', projectId: 'text?', taskId: 'text?', title: 'text', reason: 'text',
    due: 'text?', link: 'json?', steps: 'json', state: 'text', createdAt: 'int',
  },
  activities: { id: 'text', projectId: 'text?', kind: 'text', text: 'text', url: 'text?', at: 'int' },
  workDays: { id: 'text', kind: 'text', start: 'int?', end: 'int?', rest: 'int?', updatedAt: 'int' },
  workEntries: WORK,
  hiddenWorks: { ...WORK, hiddenAt: 'int' },
  timeLogs: {
    id: 'text', site: 'text', no: 'int', scope: 'text', day: 'text', iid: 'int', url: 'text', title: 'text', labels: 'json', seconds: 'int', summary: 'text',
    ask: 'json?', leftAt: 'int?',
  },
  chatLinks: { id: 'text', kind: 'text', record: 'text', day: 'text?', start: 'int?', end: 'int?', place: 'text?', spot: 'text?', version: 'text', keptAt: 'int?', createdAt: 'int' },
  app: { id: 'text', focus: 'text?' },
};
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

export const emptyState = (): State => ({
  projects: {}, sections: {}, tasks: {}, waits: {}, meetings: {}, messages: {}, notes: {}, suggestions: {}, activities: {}, workDays: {}, workEntries: {}, hiddenWorks: {}, timeLogs: {}, chatLinks: {},
  app: { app: { id: 'app', focus: null } },
});

/**
 * Tek satırlık değişiklik. `b` öncesi, `a` sonrasıdır.
 * b boşsa satır eklendi, a boşsa silindi, ikisi de doluysa yalnız değişen alanlar yazılıdır.
 */
export type Change<K extends TableName = TableName> = {
  [T in K]: { t: T; id: Id; b: Partial<Tables[T]> | null; a: Partial<Tables[T]> | null };
}[K];

type AnyRow = Record<string, unknown> & { id: Id };
type AnyTables = Record<TableName, Record<Id, AnyRow>>;

export function same(x: unknown, y: unknown): boolean {
  if (x === y) return true;
  if (typeof x !== 'object' || typeof y !== 'object' || !x || !y || Array.isArray(x) !== Array.isArray(y)) return false;
  const kx = Object.keys(x), ky = Object.keys(y);
  return kx.length === ky.length && kx.every((k) => same((x as AnyRow)[k], (y as AnyRow)[k]));
}

export function applyChanges(state: State, changes: readonly Change[]): State {
  const next = { ...state } as unknown as AnyTables;
  const copied = new Set<TableName>();
  for (const c of changes) {
    if (!copied.has(c.t)) {
      next[c.t] = { ...next[c.t] };
      copied.add(c.t);
    }
    const table = next[c.t];
    if (c.a === null) delete table[c.id];
    else if (c.b === null) table[c.id] = c.a as AnyRow;
    else if (table[c.id]) table[c.id] = { ...table[c.id]!, ...c.a } as AnyRow;
  }
  return next as unknown as State;
}

/** Değişiklikleri üst üste biriktirir, sonunda satır başına tek net değişiklik verir. */
export class Draft {
  #base: AnyTables;
  #rows = new Map<string, { t: TableName; id: Id; row: AnyRow | null }>();
  /** Bir kez dolaşılan tabloların son hâli. Silinen satırın yeri null’dır. */
  #tables = new Map<TableName, Map<Id, AnyRow | null>>();
  constructor(state: State) {
    this.#base = state as unknown as AnyTables;
  }
  get<K extends TableName>(t: K, id: Id | null): Tables[K] | undefined {
    if (id === null) return undefined;
    const hit = this.#rows.get(t + '/' + id);
    return (hit ? (hit.row ?? undefined) : this.#base[t][id]) as Tables[K] | undefined;
  }
  all<K extends TableName>(t: K): Tables[K][] {
    let rows = this.#tables.get(t);
    if (!rows) {
      this.#tables.set(t, (rows = new Map(Object.entries(this.#base[t]))));
      for (const r of this.#rows.values()) if (r.t === t) rows.set(r.id, r.row);
    }
    return [...rows.values()].filter((r) => r !== null) as unknown as Tables[K][];
  }
  #set(t: TableName, id: Id, row: AnyRow | null) {
    this.#rows.set(t + '/' + id, { t, id, row });
    this.#tables.get(t)?.set(id, row);
  }
  put<K extends TableName>(t: K, row: Tables[K]) {
    this.#set(t, row.id, row as unknown as AnyRow);
  }
  patch<K extends TableName>(t: K, id: Id, fields: Partial<Tables[K]>) {
    const row = this.get(t, id);
    if (row) this.put(t, { ...row, ...fields });
  }
  remove(t: TableName, id: Id) {
    this.#set(t, id, null);
  }
  changes(): Change[] {
    const out: Change[] = [];
    for (const { t, id, row } of this.#rows.values()) {
      const before = this.#base[t][id];
      if (!before && !row) continue;
      if (!before || !row) {
        out.push({ t, id, b: before ?? null, a: row } as Change);
        continue;
      }
      const b: Record<string, unknown> = {}, a: Record<string, unknown> = {};
      for (const k of Object.keys(row)) if (!same(before[k], row[k])) (b[k] = before[k]), (a[k] = row[k]);
      if (Object.keys(a).length) out.push({ t, id, b, a } as Change);
    }
    return out;
  }
}

/** Eski sürümün geçmişe yazdığı satırda sonradan eklenen alanlar yoktur. Boş kalabilenler boş gelir. */
const whole = (t: TableName, row: object) => ({
  ...Object.fromEntries(Object.entries(TABLES[t]).filter(([, type]) => type.endsWith('?')).map(([name]) => [name, null])), ...row,
});

/** Verilen değişiklikleri şimdiki durumda geri alan değişiklikleri üretir. */
export function revert(state: State, changes: readonly Change[]): Change[] {
  const d = new Draft(state);
  undoIn(d, changes);
  return d.changes();
}
/** Değişiklikleri taslakta geri alır. Sonradan başka bir yerden yazılmış alanlara dokunmaz. */
export function undoIn(d: Draft, changes: readonly Change[]) {
  for (const c of [...changes].reverse()) {
    const now = d.get(c.t, c.id) as AnyRow | undefined;
    if (c.b === null) d.remove(c.t, c.id);
    else if (c.a === null) {
      if (!now) d.put(c.t, whole(c.t, c.b) as never);
    } else if (now) {
      const fields: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(c.b)) if (same(now[k], (c.a as Record<string, unknown>)[k])) fields[k] = v;
      d.patch(c.t, c.id, fields as never);
    }
  }
}

export const byPos = (x: { pos: number }, y: { pos: number }) => x.pos - y.pos;
export const activeProjects = (s: State) => Object.values(s.projects).filter((p) => !p.archivedAt).sort(byPos);
export const allSteps = (t: Pick<Task, 'steps'>) => t.steps.flatMap((g) => g.items);

/** İki durum arasındaki fark. */
export function diffStates(from: State, to: State): Change[] {
  const d = new Draft(from);
  for (const t of TABLE_NAMES) {
    for (const row of Object.values(to[t])) if (from[t][row.id] !== row) d.put(t, row as never);
    for (const id of Object.keys(from[t])) if (!(id in to[t])) d.remove(t, id);
  }
  return d.changes();
}

/** Sahipsiz kalan bağları onarır: silinmiş projeye, başlığa ya da işe bakan kayıt kalmaz. */
export function heal(s: State): Change[] {
  const d = new Draft(s);
  const gone = (projectId: Id | null) => projectId !== null && !s.projects[projectId];
  for (const x of Object.values(s.sections)) if (gone(x.projectId)) d.remove('sections', x.id);
  for (const t of Object.values(s.tasks)) {
    if (gone(t.projectId)) d.patch('tasks', t.id, { projectId: null, sectionId: null });
    else if (t.sectionId && s.sections[t.sectionId]?.projectId !== t.projectId) d.patch('tasks', t.id, { sectionId: null });
  }
  for (const t of ['waits', 'meetings', 'notes'] as const) {
    for (const x of Object.values(s[t])) if (gone(x.projectId)) d.patch(t, x.id, { projectId: null });
  }
  for (const n of Object.values(s.notes)) if (n.meetingId && !s.meetings[n.meetingId]) d.patch('notes', n.id, { meetingId: null });
  for (const t of ['messages', 'activities'] as const) for (const x of Object.values(s[t])) if (gone(x.projectId)) d.remove(t, x.id);
  // Projesi kalmayan GitLab önerisi projesiz bekler, geçildiği de unutulmaz. Yapay zekânınki o proje için hazırlanmıştı, gider.
  for (const x of Object.values(s.suggestions)) {
    if ((x.taskId && !s.tasks[x.taskId]) || (gone(x.projectId) && x.source !== 'gitlab')) d.remove('suggestions', x.id);
    else if (gone(x.projectId)) d.patch('suggestions', x.id, { projectId: null });
  }
  // Çalışma satırı hiçbir bağla birlikte gitmez, yalnız bağı kopar.
  for (const x of Object.values(s.workEntries)) {
    if (gone(x.projectId)) d.patch('workEntries', x.id, { projectId: null });
    if (x.taskId && !s.tasks[x.taskId]) d.patch('workEntries', x.id, { taskId: null });
    if (x.meetingId && !s.meetings[x.meetingId]) d.patch('workEntries', x.id, { meetingId: null, meetingDay: null });
  }
  const focus = s.app.app!.focus;
  if (focus && (!s.tasks[focus] || s.tasks[focus].doneAt)) d.patch('app', 'app', { focus: null });
  return d.changes();
}
