import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { emptyState, TABLE_NAMES, TABLES, type Change, type State, type TableName } from '../core/model.ts';

/** “ASTA”: dosyanın Asistan’a ait olduğunu gösterir. */
export const APPLICATION_ID = 0x41535441;
const LINKS: Partial<Record<TableName, Record<string, TableName>>> = {
  sections: { projectId: 'projects' }, tasks: { projectId: 'projects', sectionId: 'sections' }, waits: { projectId: 'projects' },
  meetings: { projectId: 'projects' }, messages: { projectId: 'projects' }, notes: { projectId: 'projects', meetingId: 'meetings' },
  suggestions: { projectId: 'projects', taskId: 'tasks' },
  activities: { projectId: 'projects' }, workEntries: { projectId: 'projects', taskId: 'tasks', meetingId: 'meetings' }, app: { focus: 'tasks' },
};
const SQL_TYPES = { text: 'TEXT', int: 'INTEGER', real: 'REAL', json: 'TEXT' } as const;

function column(t: TableName, name: string) {
  const type = (TABLES[t] as Record<string, string>)[name]!, kind = type.replace('?', '') as keyof typeof SQL_TYPES, target = LINKS[t]?.[name];
  return [
    `"${name}" ${SQL_TYPES[kind]}`, name === 'id' ? 'PRIMARY KEY' : '', type.endsWith('?') ? '' : 'NOT NULL',
    kind === 'json' ? `CHECK (json_valid("${name}"))` : '',
    target ? `REFERENCES "${target}"(id) DEFERRABLE INITIALLY DEFERRED` : '',
  ].filter(Boolean).join(' ');
}
const createTable = (t: TableName) =>
  `CREATE TABLE "${t}" (\n  ${Object.keys(TABLES[t]).map((name) => column(t, name)).join(',\n  ')}\n) STRICT, WITHOUT ROWID;`;
/** Yeni kurulumda ilk adım bugünkü şemayı yazar, bu yüzden sonraki adımlar yalnız eksik olanı ekler. */
const columnsOf = (db: DatabaseSync, t: TableName) => new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all(t).map((r) => r.name));
function addMissing(db: DatabaseSync, t: TableName, ...names: string[]) {
  const there = columnsOf(db, t);
  if (!there.size) db.exec(createTable(t));
  else for (const name of names) if (!there.has(name)) db.exec(`ALTER TABLE "${t}" ADD COLUMN ${column(t, name)}`);
}

/** Şema adımları sırayla uygulanır. Yayımlanan adım değiştirilmez, sona yenisi eklenir. */
const MIGRATIONS: ((db: DatabaseSync) => void)[] = [
  (db) => {
    for (const t of TABLE_NAMES) db.exec(createTable(t));
    db.exec(`
      INSERT INTO app (id, focus) VALUES ('app', NULL);
      CREATE TABLE journal (
        id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, ref INTEGER,
        text TEXT NOT NULL, about TEXT NOT NULL, undoable INTEGER NOT NULL, changes TEXT NOT NULL
      ) STRICT;
      CREATE INDEX journal_at ON journal (at);
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT, WITHOUT ROWID;
      PRAGMA application_id = ${APPLICATION_ID};`);
  },
  // 1.3.0: toplantının yeri ve katılımı, başlığın GitLab işi, notlar.
  (db) => {
    addMissing(db, 'sections', 'link');
    addMissing(db, 'meetings', 'place', 'attended');
    addMissing(db, 'notes');
  },
  // 1.4.0: çalışma günlüğü. Eski görevlerden kayıt üretilmez, iki tablo da boş başlar.
  (db) => {
    addMissing(db, 'workDays');
    addMissing(db, 'workEntries');
  },
  // 1.7.0: son günü Asistan’da belirlenen görev, GitLab’dan alınan çalışmanın kaynağı. Var olan görevler eskisi gibi GitLab’daki teslimi izler.
  (db) => {
    addMissing(db, 'tasks', 'dueSetAt');
    addMissing(db, 'workEntries', 'source');
  },
  // 1.8.0: planlı açık işler bir kez teslim sırasına girer. Yalnız kendi aralarında yer değiştirirler; tarihleri ve aynı gün biten işlerin sırası değişmez.
  // Asistan’ın koyduğu tarih ayrı saklanır. Var olan görevlerde kimin koyduğu bilinmez, hepsi kullanıcının son günü sayılır.
  (db) => {
    addMissing(db, 'tasks', 'autoDue');
    const open = 'FROM tasks WHERE doneAt IS NULL AND week IS NOT NULL ORDER BY', move = db.prepare('UPDATE tasks SET pos = ? WHERE id = ?');
    const places = db.prepare(`SELECT pos ${open} pos, id`).all();
    db.prepare(`SELECT id ${open} coalesce(due, '8 ' || day, '9'), pos, id`).all().forEach((r, i) => move.run(places[i]!.pos!, r.id!));
  },
  // 1.11.0: GitLab’daki süre kayıtlarının kopyası ve günlükten gizlenen satırlar. İkisi de boş başlar, var olan satırlar ve işaretler değişmez.
  (db) => {
    addMissing(db, 'hiddenWorks');
    addMissing(db, 'timeLogs');
  },
  // 1.13.1: Rocket.Chat’ten onaylanan kayıtların kaynağı. Boş başlar.
  (db) => addMissing(db, 'chatLinks'),
  // 1.13.1: görevde istenmeyen GitLab işleri. Boş başlar, var olan bağlar değişmez.
  (db) => addMissing(db, 'tasks', 'declined'),
  // 1.13.1: Chat’ten alınan toplantının takvimdeki günü.
  (db) => addMissing(db, 'chatLinks', 'spot'),
  // 1.13.1: saklanan mesajın metnini hangi hesap okudu?
  (db) => addMissing(db, 'messages', 'reader'),
];
export const SCHEMA_VERSION = MIGRATIONS.length;

export const pragma = (db: DatabaseSync, name: string) => Object.values(db.prepare(`PRAGMA ${name}`).get() ?? {})[0];

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

export function migrate(db: DatabaseSync) {
  const version = Number(pragma(db, 'user_version'));
  if (version === SCHEMA_VERSION) return;
  transaction(db, () => {
    for (const step of MIGRATIONS.slice(version)) step(db);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

type Row = Record<string, unknown>;
const isJson = (t: TableName, column: string) => (TABLES[t] as Record<string, string>)[column]!.startsWith('json');
const encode = (t: TableName, column: string, value: unknown) =>
  (value === null || !isJson(t, column) ? value : JSON.stringify(value)) as SQLInputValue;

export function readState(db: DatabaseSync): State {
  const state = emptyState() as unknown as Record<TableName, Record<string, Row>>;
  for (const t of TABLE_NAMES) {
    const json = Object.keys(TABLES[t]).filter((c) => isJson(t, c));
    for (const raw of db.prepare(`SELECT * FROM "${t}"`).all() as Row[]) {
      const row = { ...raw };
      for (const c of json) if (row[c] !== null) row[c] = JSON.parse(row[c] as string);
      state[t][row.id as string] = row;
    }
  }
  return state as unknown as State;
}

export function writeChange(db: DatabaseSync, { t, id, b, a }: Change) {
  if (a === null) {
    db.prepare(`DELETE FROM "${t}" WHERE id = ?`).run(id);
    return;
  }
  const columns = Object.keys(a).filter((c) => c in TABLES[t]), values = columns.map((c) => encode(t, c, (a as Row)[c]));
  if (b === null) {
    db.prepare(`INSERT INTO "${t}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...values);
  } else {
    db.prepare(`UPDATE "${t}" SET ${columns.map((c) => `"${c}" = ?`).join(', ')} WHERE id = ?`).run(...values, id);
  }
}
