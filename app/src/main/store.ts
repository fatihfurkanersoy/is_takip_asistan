import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { execute, Refusal, type Command } from '../core/commands.ts';
import { clock, dayAt, fmtDay, isDay, minutesAt } from '../core/dates.ts';
import { newId } from '../core/ids.ts';
import { applyChanges, Draft, heal, revert, TABLE_NAMES, undoIn, type Change, type Id, type State } from '../core/model.ts';
import type { HistoryEntry, RunResult, UndoInfo } from '../core/protocol.ts';
import { keepBacked, undoEffect } from '../core/time-sync.ts';
import { APPLICATION_ID, migrate, pragma, readState, SCHEMA_VERSION, transaction, writeChange } from './database.ts';

const FILE = 'asistan.db', BACKUPS = 'yedekler', BEFORE_UPDATE = 'guncelleme-oncesi-';
/** Klasör yerine verilirse kayıtlar yalnız bellekte durur, kapanınca gider. */
export const MEMORY = ':memory:';
const KEEP_BACKUPS = 30, KEEP_UPDATES = 10, KEEP_HISTORY = 365 * 86_400_000;
/** Bırakılan kaynakların kimlik başlangıcı → o anki son geçmiş satırı. */
const CUTS = 'cuts';
type Cuts = Record<string, number>;
/** Aynı nota bu kadar ara vermeden yazılanlar geçmişte tek satırdır. */
const SITTING = 3_600_000;
const KEPT = 'Süresi GitLab’da duran satır günlükte kaldı.';
type Kind = 'do' | 'undo' | 'redo' | 'restore';
interface Entry { id: number; at: number; kind: Kind; ref: number | null; text: string; about: string; undoable: number; changes: string }
export interface StoreOptions { now?: () => number; updating?: boolean; log?: (where: string, error: unknown) => void }

/** Kayıtların tek sahibi: her işlem, geçmiş satırıyla birlikte tek hamlede diske yazılır. */
export class Store {
  state!: State;
  /** Her değişiklikte ve yedeğe dönünce bir artar. Pencereler sırayı bununla izler. */
  rev = 0;
  /** Bozuk dosya yedekten döndürüldüyse kullanıcıya gösterilecek açıklama. */
  recovered: string | null = null;
  /** Yeni bir sürüm eskisinin kayıtlarını yedekleyip açtıysa true. */
  updated = false;
  /** Kayıt dosyası ilk kez bu açılışta oluştuysa true. Boş duran eski kayıt, dosyası silinip yedekleri kalan klasör ve bozulan kayıt ilk açılış sayılmaz. */
  readonly fresh: boolean;
  readonly folder: string;
  readonly file: string;
  #db!: DatabaseSync;
  #now: () => number;
  #log: (where: string, error: unknown) => void;
  #undo: number[] = [];
  #redo: number[] = [];
  #listeners = new Set<(changes: Change[]) => void>();

  static open(folder: string, options: StoreOptions = {}) {
    return new Store(folder, options);
  }
  private constructor(folder: string, { now = Date.now, updating = false, log = console.error }: StoreOptions) {
    this.folder = folder;
    this.file = folder === MEMORY ? MEMORY : path.join(folder, FILE);
    this.#now = now;
    this.#log = log;
    if (folder !== MEMORY) fs.mkdirSync(folder, { recursive: true });
    const first = folder !== MEMORY && !fs.existsSync(this.file) && !fs.existsSync(path.join(folder, BACKUPS));
    try {
      this.#connect(updating);
    } catch (error) {
      if (!isDamaged(error)) throw error;
      this.#recover();
    }
    this.fresh = first && !this.recovered;
  }

  #connect(updating = false) {
    const existed = fs.existsSync(this.file);
    if (existed && fs.statSync(this.file).size === 0 && this.backups().length) throw new Damaged();
    const db = new DatabaseSync(this.file);
    try {
      if (existed) checkFile(db);
      db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
      if (existed && updating) this.#keepOld(db);
      migrate(db);
      db.prepare('DELETE FROM journal WHERE at < ?').run(this.#now() - KEEP_HISTORY);
      this.state = readState(db);
    } catch (error) {
      db.close();
      throw error;
    }
    this.#db = db;
    this.#loadStacks();
  }

  #recover() {
    const broken = freeFile(path.join(this.folder, `asistan-bozuk-${fileStamp(this.#now())}`));
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(this.file + suffix)) fs.renameSync(this.file + suffix, broken + suffix);
    }
    for (const backup of this.backups()) {
      try {
        inspectBackup(backup.file);
      } catch {
        continue;
      }
      fs.copyFileSync(backup.file, this.file);
      this.#connect();
      this.recovered = `Kayıt dosyası bozulmuştu, ${backup.label} yedeğine dönüldü. Bozuk dosya silinmedi.`;
      return;
    }
    this.#connect();
    this.recovered = 'Kayıt dosyası bozulmuştu ve yedek bulunamadı. Bozuk dosya veri klasöründe duruyor.';
  }

  close() {
    if (this.#db.isOpen) this.#db.close();
  }
  onChange(listener: (changes: Change[]) => void) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  // İşlemler

  run(command: Command): RunResult {
    const now = this.#now();
    const r = execute(this.state, command, { now, today: dayAt(now), id: () => newId(now) });
    if (!r.changes.length) return this.#result([], r.notice, r.created);
    const ongoing = command.type === 'note.edit' ? this.#ongoing(r.changes) : null;
    if (ongoing) return this.#publish(this.#extend(ongoing, r.changes), r.notice, r.created);
    const { id, changes } = this.#commit(r.changes, { kind: 'do', ref: null, text: r.text, about: r.about, undoable: r.undoable });
    if (r.undoable) {
      this.#undo.push(id);
      this.#redo = [];
    }
    return this.#publish(changes, r.notice, r.created);
  }
  undo(): RunResult {
    return this.#step('undo', this.#undo, this.#redo, 'Geri alınacak işlem yok.');
  }
  redo(): RunResult {
    return this.#step('redo', this.#redo, this.#undo, 'Yinelenecek işlem yok.');
  }
  /** Yineleme, geri alma satırını geri almaktır: ikisi aynı yoldan geçer. */
  #step(kind: 'undo' | 'redo', from: number[], to: number[], empty: string): RunResult {
    const target = from.at(-1);
    if (target === undefined) throw new Refusal(empty);
    const e = this.#entry(target), all = revert(this.state, changesOf(e, this.#cuts)), safe = keepBacked(this.state, all);
    const { id, changes } = this.#commit(safe, { kind, ref: target, text: this.#label(e), about: e.about, undoable: true });
    from.pop();
    to.push(id);
    return this.#publish(changes, `${kind === 'undo' ? 'Geri alındı' : 'Yinelendi'}: ${this.#label(e)}${safe.length < all.length ? `. ${KEPT}` : ''}`, null);
  }
  /** Geri alma satırları, ilk işlemin açıklamasını taşır. */
  #label(e: Entry) {
    return e.text.replace(/\.$/, '');
  }

  /** Verilen geçmiş satırının hemen sonrasındaki hâle döner. Dönüş de geri alınabilir. */
  rewind(entryId: number): RunResult {
    const target = this.#entry(entryId), past = new Draft(this.state), cuts = this.#cuts;
    // Sondan başa tek tek okunur, uzun geçmişin tamamı belleğe alınmaz.
    const later = this.#db.prepare('SELECT id, changes FROM journal WHERE id > ? ORDER BY id DESC').iterate(entryId) as Iterable<Pick<Entry, 'id' | 'changes'>>;
    for (const e of later) undoIn(past, changesOf(e, cuts));
    const when = `${fmtDay(dayAt(target.at))} ${clock(minutesAt(target.at))}`, all = past.changes(), difference = keepBacked(this.state, all);
    if (!difference.length) return this.#result([], 'Kayıtlar zaten bu hâlde.', null);
    const { id, changes } = this.#commit(difference, {
      kind: 'restore', ref: entryId, text: `${when} anına dönüldü`, about: '', undoable: true,
    });
    this.#undo.push(id);
    this.#redo = [];
    return this.#publish(changes, `${when} anına dönüldü.${difference.length < all.length ? ` ${KEPT}` : ''}`, null);
  }

  /** GitLab ve yapay zekâdan gelen bilgi: saklanır, geçmişe yazılmaz. */
  external(changes: Change[]) {
    if (!changes.length) return;
    const { all, next } = this.#healed(changes);
    transaction(this.#db, () => all.forEach((c) => writeChange(this.#db, c)));
    this.state = next;
    this.#publish(all);
  }

  /**
   * Dışarıdan gelen satırların kaynağı bırakıldı: bağlantı kesildi, hesap değişti ya da bölüm kapatıldı.
   * Buraya kadarki işlemler geri alınınca kimliği böyle başlayan satırlara dokunulmaz, silinmiş olanlar geri gelmez.
   */
  cut(...starts: string[]) {
    const last = Number(Object.values(this.#db.prepare('SELECT max(id) FROM journal').get()!)[0]), cuts = this.#cuts;
    if (last && starts.some((x) => cuts[x] !== last)) this.setMeta(CUTS, { ...cuts, ...Object.fromEntries(starts.map((x) => [x, last])) } satisfies Cuts);
  }
  get #cuts(): Cuts {
    return this.getMeta<Cuts>(CUTS) ?? {};
  }

  /** Değişiklikler, kopardıkları bağların onarımıyla birlikte; ve hepsi yazılınca geçerli olacak durum. */
  #healed(changes: Change[]) {
    const next = applyChanges(this.state, changes), repairs = heal(next);
    return { all: [...changes, ...repairs], next: applyChanges(next, repairs) };
  }
  #commit(changes: Change[], e: { kind: Kind; ref: number | null; text: string; about: string; undoable: boolean }) {
    const { all, next } = this.#healed(changes);
    const id = transaction(this.#db, () => {
      for (const c of all) writeChange(this.#db, c);
      const { lastInsertRowid } = this.#db
        .prepare('INSERT INTO journal (at, kind, ref, text, about, undoable, changes) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(this.#now(), e.kind, e.ref, e.text, e.about, e.undoable ? 1 : 0, JSON.stringify(all));
      return Number(lastInsertRowid);
    });
    this.state = next;
    return { id, changes: all };
  }
  /** Yazılmakta olan notun geçmiş satırı. Araya başka iş girdiyse yoktur. */
  #ongoing(changes: Change[]): Entry | null {
    const last = this.#db.prepare('SELECT * FROM journal ORDER BY id DESC LIMIT 1').get() as Entry | undefined;
    if (!last || last.kind !== 'do' || last.id !== this.#undo.at(-1) || this.#now() - last.at > SITTING) return null;
    const [first, ...more] = JSON.parse(last.changes) as Change[];
    return !more.length && changes.length === 1 && first?.t === 'notes' && first.id === changes[0]!.id && first.a ? last : null;
  }
  #extend(entry: Entry, changes: Change[]) {
    const [first] = JSON.parse(entry.changes) as Change<'notes'>[], next = changes[0] as Change<'notes'>;
    const whole = { ...next, b: first!.b && { ...next.b, ...first!.b }, a: { ...first!.a, ...next.a } };
    transaction(this.#db, () => {
      for (const c of changes) writeChange(this.#db, c);
      this.#db.prepare('UPDATE journal SET at = ?, changes = ? WHERE id = ?').run(this.#now(), JSON.stringify([whole]), entry.id);
    });
    this.state = applyChanges(this.state, changes);
    return changes;
  }
  /** Buraya gelindiğinde kayıt diske yazılmıştır. Dinleyenin hatası onu başarısız göstermez, ötekileri de durdurmaz. */
  #publish(changes: Change[], notice: string | null = null, created: Id | null = null): RunResult {
    this.rev++;
    for (const listener of this.#listeners) {
      try {
        listener(changes);
      } catch (error) {
        this.#log('kayıt sonrası', error);
      }
    }
    return this.#result(changes, notice, created);
  }
  #result(changes: Change[], notice: string | null, created: Id | null): RunResult {
    return { rev: this.rev, changes, notice, created, undo: this.undoInfo };
  }

  // Geçmiş

  #entry(id: number): Entry {
    const e = this.#db.prepare('SELECT * FROM journal WHERE id = ?').get(id) as Entry | undefined;
    if (!e) throw new Refusal('Bu geçmiş kaydı artık yok.');
    return e;
  }
  #loadStacks() {
    this.#undo = [];
    this.#redo = [];
    const rows = this.#db.prepare('SELECT id, kind, ref, undoable FROM journal ORDER BY id').all() as Pick<Entry, 'id' | 'kind' | 'ref' | 'undoable'>[];
    for (const { id, kind, ref, undoable } of rows) {
      if (!undoable) continue;
      if (kind === 'undo') {
        this.#undo = this.#undo.filter((x) => x !== ref);
        this.#redo.push(id);
      } else {
        if (kind === 'redo') this.#redo = this.#redo.filter((x) => x !== ref);
        else this.#redo = [];
        this.#undo.push(id);
      }
    }
  }
  get undoInfo(): UndoInfo {
    const [undo, redo] = [this.#undo.at(-1), this.#redo.at(-1)].map((id) => (id === undefined ? null : this.#entry(id)));
    const effect = (e: Entry) => { const all = revert(this.state, changesOf(e, this.#cuts)); return undoEffect(this.state, all, keepBacked(this.state, all)); };
    return { undo: undo ? { text: undo.text, about: undo.about, effect: effect(undo) } : null, redo: redo ? { text: redo.text, about: redo.about } : null };
  }
  history({ before = Number.MAX_SAFE_INTEGER, until = Number.MAX_SAFE_INTEGER, limit = 100 }: { before?: number; until?: number; limit?: number } = {}): HistoryEntry[] {
    return this.#db
      .prepare('SELECT id, at, kind, text, about FROM journal WHERE id < ? AND at <= ? AND undoable = 1 ORDER BY id DESC LIMIT ?')
      .all(before, until, limit) as unknown as HistoryEntry[];
  }

  // Ayarlar ve küçük bilgiler

  getMeta<T>(key: string): T | undefined {
    const row = this.#db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
    return row && (JSON.parse(row.value) as T);
  }
  setMeta(key: string, value: unknown) {
    if (value === undefined) this.#db.prepare('DELETE FROM meta WHERE key = ?').run(key);
    else this.#db.prepare('INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
  }

  // Yedek

  /** En yeniden eskiye otomatik yedekler. */
  backups(): { file: string; label: string }[] {
    const dir = path.join(this.folder, BACKUPS);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir)
      .flatMap((name) => {
        const day = /^asistan-(\d{4}-\d{2}-\d{2})\.db$/.exec(name)?.[1];
        return isDay(day) ? [{ file: path.join(dir, name), label: fmtDay(day), day }] : [];
      })
      .sort((a, b) => b.day.localeCompare(a.day))
      .map(({ file, label }) => ({ file, label }));
  }
  /** Bugünün yedeği duruyorsa true. Yedeklenecek kayıt yoksa false döner, ilk kayıtla birlikte yeniden denenir. */
  dailyBackup() {
    if (TABLE_NAMES.every((t) => t === 'app' || !Object.keys(this.state[t]).length)) return false;
    const file = path.join(this.folder, BACKUPS, `asistan-${dayAt(this.#now())}.db`);
    if (fs.existsSync(file)) return true;
    this.backupTo(file);
    for (const old of this.backups().slice(KEEP_BACKUPS)) fs.rmSync(old.file);
    return true;
  }
  /** Tutarlı tek dosyalık kopya. */
  backupTo(file: string) {
    if (this.#isOwn(file)) throw new Refusal('Yedek için başka bir dosya seç.');
    writeBackup(this.#db, file);
  }
  /** Yeni sürüm kayıtlara dokunmadan önceki hâl. Hiç kullanılmamış kayıt dosyası yedeklenmez. */
  #keepOld(db: DatabaseSync) {
    if (!pragma(db, 'user_version') || !db.prepare('SELECT 1 FROM journal LIMIT 1').get()) return;
    this.updated = true;
    const dir = path.join(this.folder, BACKUPS);
    try {
      writeBackup(db, freeFile(path.join(dir, BEFORE_UPDATE + fileStamp(this.#now()))));
      const old = fs.readdirSync(dir).filter((name) => name.startsWith(BEFORE_UPDATE)).sort().reverse().slice(KEEP_UPDATES);
      for (const name of old) fs.rmSync(path.join(dir, name));
    } catch {
      // Program yine açılır. Yedek yazılamıyorsa günlük yedek de alınamaz, Ayarlar’da o yazar.
    }
  }
  #isOwn(file: string) {
    return path.resolve(file).toLowerCase() === path.resolve(this.file).toLowerCase();
  }
  /** Dönülecek yedeği doğrular ve içindekileri sayar. */
  inspect(file: string) {
    if (this.#isOwn(file)) throw new Refusal('Bu, şu an kullandığın kayıt dosyası. Başka bir yedek seç.');
    return inspectBackup(file);
  }
  restoreFrom(file: string) {
    this.inspect(file);
    this.backupTo(freeFile(path.join(this.folder, BACKUPS, `donus-oncesi-${fileStamp(this.#now())}`)));
    const temp = `${this.file}.gelen`, source = new DatabaseSync(file, { readOnly: true });
    try {
      copyInto(source, temp);
    } finally {
      source.close();
    }
    this.close();
    try {
      for (const suffix of ['-wal', '-shm']) fs.rmSync(this.file + suffix, { force: true });
      fs.renameSync(temp, this.file);
    } finally {
      // Dosya yerine konamazsa eski kayıtlarla devam edilir.
      this.#connect();
    }
    this.rev++;
  }
}

/** Geçmiş satırının değişiklikleri, sonradan bırakılan kaynakların satırları olmadan. */
function changesOf({ id, changes }: Pick<Entry, 'id' | 'changes'>, cuts: Cuts): Change[] {
  const gone = Object.keys(cuts).filter((start) => id <= cuts[start]!);
  return (JSON.parse(changes) as Change[]).filter((c) => !gone.some((start) => c.id.startsWith(start)));
}

class Damaged extends Error {}
/** SQLITE_CORRUPT ve SQLITE_NOTADB. Kilitli dosya ya da izin sorunu bozulma sayılmaz. */
const isDamaged = (error: unknown) => error instanceof Damaged || [11, 26].includes(Number((error as { errcode?: number }).errcode) & 0xff);
const fileStamp = (ms: number) => `${dayAt(ms)}-${clock(minutesAt(ms)).replace(':', '')}`;
/** Damga dakikaya kadardır. Aynı dakikadaki ikinci dosya öncekini ezmez, sonuna -2 eklenir. */
function freeFile(stem: string) {
  let file = `${stem}.db`;
  for (let n = 2; fs.existsSync(file); n++) file = `${stem}-${n}.db`;
  return file;
}

function checkFile(db: DatabaseSync) {
  if (Number(pragma(db, 'user_version')) > SCHEMA_VERSION) throw Error('Bu kayıtlar daha yeni bir Asistan sürümüyle yazılmış. Dosyaya dokunulmadı.');
  const tables = Number(Object.values(db.prepare('SELECT count(*) FROM sqlite_schema').get()!)[0]);
  if (tables && Number(pragma(db, 'application_id')) !== APPLICATION_ID) throw new Damaged();
  if (pragma(db, 'quick_check') !== 'ok') throw new Damaged();
}

/** Yarım kalan yazım gerçek yedeğin yerine geçmez. */
function writeBackup(db: DatabaseSync, file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.yaziliyor`;
  copyInto(db, temp);
  fs.renameSync(temp, file);
}
/** Tek dosyalık tutarlı kopya. Yeni yazılanlar bir süre -wal dosyasında bekler, düz dosya kopyası onları atlar. */
function copyInto(db: DatabaseSync, file: string) {
  fs.rmSync(file, { force: true });
  db.prepare('VACUUM INTO ?').run(file);
}

/** Dosyanın sağlam bir Asistan yedeği olduğunu doğrular ve içindekileri sayar. */
export function inspectBackup(file: string) {
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    if (Number(pragma(db, 'application_id')) !== APPLICATION_ID) throw new Damaged();
    checkFile(db);
    const count = (t: string) => Number(Object.values(db!.prepare(`SELECT count(*) FROM "${t}"`).get()!)[0]);
    return { projects: count('projects'), tasks: count('tasks'), meetings: count('meetings') };
  } catch (error) {
    if (error instanceof Error && /daha yeni/.test(error.message)) throw new Refusal('Bu yedek daha yeni bir Asistan sürümüyle alınmış.');
    throw new Refusal('Bu dosya sağlam bir Asistan yedeği değil.');
  } finally {
    db?.close();
  }
}
