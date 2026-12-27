// Çalışma günlüğünün kayıt dosyasındaki yeri: yükseltme, yeniden açılış, geri sarma, yedek ve örnek veri.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Refusal } from '../../src/core/commands.ts';
import type { Id } from '../../src/core/model.ts';
import { markOf } from '../../src/core/time-view.ts';
import { dayStatus, dayWork } from '../../src/core/work.ts';
import { workMarkdown } from '../../src/core/work-markdown.ts';
import { SCHEMA_VERSION } from '../../src/main/database.ts';
import { Records } from '../../src/main/records.ts';
import { Store } from '../../src/main/store.ts';
import { an, PZT } from '../core/yardim.ts';
import { CARSAMBA, kur, onGun } from '../core/calisma-ornek.ts';

const acik: Store[] = [], klasorler: string[] = [];
const klasor = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-calisma-'));
  klasorler.push(d);
  return d;
};
function ac(dir = klasor(), secim: { updating?: boolean } = {}) {
  let simdi = an(CARSAMBA, '18:00');
  const s = Store.open(dir, { now: () => (simdi += 1000), ...secim });
  acik.push(s);
  return { s, dir };
}
after(() => {
  for (const s of acik) s.close();
  for (const d of klasorler) fs.rmSync(d, { recursive: true, force: true });
});
/** On günlük örneği komutlarla yazar. */
function doldur(s: Store) {
  const adimlar = kur();
  let adim = adimlar.next();
  while (!adim.done) adim = adimlar.next(s.run(adim.value).created!);
}
const satirlar = (s: Store) => Object.values(s.state.workEntries);
const gorev = (s: Store, title: string, projectId: Id | null = null) => s.run({ type: 'task.add', title, projectId }).created!;
/** Eski sürümün kaydı: biten ve açık birer görev. */
function eski(sema: string) {
  const dir = klasor(), db = new DatabaseSync(path.join(dir, 'asistan.db'));
  db.exec(fs.readFileSync(new URL(`./${sema}`, import.meta.url), 'utf8'));
  db.exec(`
    INSERT INTO projects (id, name, color, icon, pos, labels, repos, createdAt) VALUES ('p1', 'Motor ECU', '#ff7b61', 'chip', 1, '[]', '[]', 1);
    INSERT INTO tasks (id, projectId, title, week, doneAt, pos, steps, createdAt) VALUES ('t1', 'p1', 'Biten iş', '${PZT}', ${an(PZT)}, 1, '[]', 1), ('t2', 'p1', 'Açık iş', '${PZT}', NULL, 2, '[]', 1);`);
  db.prepare('INSERT INTO journal (at, kind, ref, text, about, undoable, changes) VALUES (?, ?, NULL, ?, ?, 1, ?)')
    .run(an(PZT), 'do', 'Görev tamamlandı', 'Biten iş', JSON.stringify([{ t: 'tasks', id: 't1', b: { doneAt: null }, a: { doneAt: an(PZT) } }]));
  db.close();
  return dir;
}
const semasi = (dir: string) => {
  const db = new DatabaseSync(path.join(dir, 'asistan.db'), { readOnly: true });
  // Yükselen dosyada yeni sütun sonda durur, sıraya bakılmaz.
  const tablolar = db.prepare("SELECT m.name AS tablo, c.name, c.type, c.\"notnull\", c.pk FROM sqlite_schema m, pragma_table_info(m.name) c WHERE m.type = 'table' ORDER BY 1, 2").all().map((r) => Object.values(r).join(' '));
  const surum = Object.values(db.prepare('PRAGMA user_version').get()!)[0], kopuk = db.prepare('PRAGMA foreign_key_check').all();
  db.close();
  return { tablolar, surum, kopuk };
};

test('kapanıp açılınca günlük yerindedir, aniden kapansa da kaybolmaz', () => {
  const { s, dir } = ac();
  doldur(s);
  assert.equal(satirlar(ac(dir).s).length, 17, 'close() çağrılmadan ikinci bağlantı açılır');
  const once = s.state;
  s.close();
  const yeni = ac(dir).s;
  assert.deepEqual(yeni.state, once);
  assert.equal(workMarkdown(yeni.state, '2026-12-14', CARSAMBA).text, workMarkdown(onGun(), '2026-12-14', CARSAMBA).text);
  yeni.close();
  assert.deepEqual(semasi(dir).kopuk, []);
});

for (const [sema, ad] of [['sema-1.2.0.sql', '1.2.0'], ['sema-1.3.0.sql', '1.3.0'], ['sema-1.6.2.sql', '1.6.2']] as const) {
  test(`${ad}’ın kayıtları yükselir: günlük boş başlar, yeni kurulumla aynı şemadadır`, () => {
    const dir = eski(sema), { s } = ac(dir, { updating: true });
    assert.deepEqual([s.state.workDays, s.state.workEntries], [{}, {}], 'eskiden biten işe süre uydurulmaz');
    assert.deepEqual(Object.values(s.state.tasks).map((t) => [t.title, !!t.doneAt, t.dueSetAt, t.autoDue]), [['Biten iş', true, null, null], ['Açık iş', false, null, null]], 'son günler eskisi gibi GitLab’ı izler');
    s.run({ type: 'work.finish', id: 't2', day: PZT, minutes: 90 });
    s.undo();
    assert.deepEqual([s.state.workEntries, s.state.tasks.t2!.doneAt], [{}, null]);
    s.undo();
    assert.equal(s.state.tasks.t1!.doneAt, null, 'eski sürümün geçmişi geri alınabilir');
    s.redo();
    s.redo();
    const once = s.state;
    s.close();
    assert.deepEqual(ac(dir).s.state, once);
    const { s: ilk, dir: taze } = ac();
    ilk.close();
    const [yukselen, kurulan] = [semasi(dir), semasi(taze)];
    assert.deepEqual(yukselen.tablolar, kurulan.tablolar);
    assert.deepEqual([yukselen.surum, kurulan.surum, yukselen.kopuk], [SCHEMA_VERSION, SCHEMA_VERSION, []]);
  });
}

test('1.8.0’a geçince planlı açık işler bir kez teslim sırasına girer, tarihleri ve plansızların yeri değişmez', () => {
  const dir = klasor(), db = new DatabaseSync(path.join(dir, 'asistan.db')), PER = '2026-12-24';
  db.exec(fs.readFileSync(new URL('./sema-1.6.2.sql', import.meta.url), 'utf8'));
  const koy = db.prepare("INSERT INTO tasks (id, title, week, day, due, doneAt, pos, steps, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 1)");
  const isler = [
    ['esnek1', PZT, null, null, null], ['plansiz', null, null, '2026-12-22', null], ['cuma', PZT, null, '2026-12-25', null], ['biten', PZT, null, PZT, an(PZT)],
    ['carsamba', PZT, CARSAMBA, null, null], ['esnek2', PZT, null, null, null], ['bugun', PZT, PER, PER, null], ['cuma2', PZT, null, '2026-12-25', null],
  ] as const;
  isler.forEach(([id, week, day, due, doneAt], i) => koy.run(id, id, week, day, due, doneAt, i + 1));
  db.close();
  const { s } = ac(dir, { updating: true }), rows = Object.values(s.state.tasks).sort((a, b) => a.pos - b.pos);
  assert.deepEqual(rows.map((t) => t.id), ['bugun', 'plansiz', 'cuma', 'biten', 'cuma2', 'carsamba', 'esnek1', 'esnek2'], 'aynı gün bitenler ve esnekler kendi sırasında kalır');
  assert.deepEqual(isler.map(([id]) => [id, s.state.tasks[id]!.week, s.state.tasks[id]!.day, s.state.tasks[id]!.due]), isler.map(([id, week, day, due]) => [id, week, day, due]));
  // Bir kez olur: sonradan elle dizilen sıra yeniden açılınca durur.
  s.run({ type: 'task.plan', id: 'esnek2', before: 'bugun' });
  s.close();
  assert.equal(Object.values(ac(dir).s.state.tasks).sort((a, b) => a.pos - b.pos)[0]!.id, 'esnek2');
});

test('görevi bitirip günlüğe yazmak geçmişte tek satırdır, geri al ve yinele ikisini birlikte yönetir', () => {
  const { s, dir } = ac(), id = gorev(s, 'Saha testine hazırlık');
  s.run({ type: 'focus.set', id });
  const once = s.history().length, r = s.run({ type: 'work.finish', id, day: CARSAMBA, minutes: 120 });
  assert.equal(s.history().length, once + 1);
  assert.deepEqual([s.history()[0]!.text, s.history()[0]!.about], ['Görev tamamlandı. 23 Aralık günlüğüne 2 sa eklendi.', 'Saha testine hazırlık']);
  s.undo();
  assert.deepEqual([s.state.workEntries, s.state.tasks[id]!.doneAt], [{}, null]);
  s.close();
  const yeni = ac(dir).s;
  yeni.redo();
  assert.deepEqual([yeni.state.workEntries[r.created!]!.minutes, !!yeni.state.tasks[id]!.doneAt], [120, true], 'yeniden açılınca da yinelenir');
});

test('reddedilen bitirme ne görevi ne günlüğü değiştirir, geçmişe de yazılmaz', () => {
  const { s, dir } = ac(), id = gorev(s, 'İş'), once = s.state, satir = s.history().length;
  assert.throws(() => s.run({ type: 'work.finish', id, day: '2026-12-24', minutes: 60 }), Refusal);
  assert.throws(() => s.run({ type: 'work.finish', id, day: CARSAMBA, minutes: 2000 }), Refusal);
  assert.equal(s.state, once);
  assert.equal(s.history().length, satir);
  assert.deepEqual(ac(dir).s.state, once);
});

test('notları sığmayan birleştirme reddedilir: satırlar, süreler, GitLab işareti ve geçmiş diskte de aynı kalır', () => {
  const { s, dir } = ac(), id = gorev(s, 'İş');
  const [pzt, car] = [[PZT, 'a'], [CARSAMBA, 'b']].map(([day, harf]) => {
    const e = s.run({ type: 'work.log', id, day: day!, minutes: 60 }).created!;
    s.run({ type: 'work.edit', id: e, note: harf!.repeat(300), marked: true });
    return e;
  });
  const once = s.state, satir = s.history().length, geri = s.undoInfo;
  for (const merge of ['add', 'replace'] as const) assert.throws(() => s.run({ type: 'work.edit', id: car!, day: PZT, merge }), /İki not birlikte 603 harf/);
  assert.deepEqual([s.state === once, s.history().length, s.undoInfo], [true, satir, geri]);
  assert.deepEqual(ac(dir).s.state, once);
  s.run({ type: 'work.edit', id: car!, day: PZT, merge: 'add', mergedNote: 'Kısa' });
  assert.deepEqual(satirlar(s).map((e) => [e.id, e.minutes, e.note, markOf(e, {})]), [[pzt, 120, 'Kısa', 'hand']]);
  s.undo();
  assert.deepEqual(s.state, once, 'geri alınca iki uzun not da yerindedir');
});

test('ay sonundaki seri taşınınca aynı tekrarın süresi diskte de tek satırda kalır, taşıma geri alınır', () => {
  const { s, dir } = ac(), id = s.run({ type: 'meeting.add', title: 'Aylık değerlendirme', projectId: null, day: '2026-08-31', start: 600, duration: 60, repeat: 'monthly' }).created!;
  const sure = () => satirlar(s).map((e) => [e.day, e.meetingDay, e.minutes]);
  s.run({ type: 'work.meet', id, from: '2026-09-30', minutes: 45 });
  s.run({ type: 'meeting.edit', id, from: '2026-08-31', day: '2026-08-30' });
  s.run({ type: 'work.meet', id, from: '2026-09-30', minutes: 60 });
  assert.deepEqual(sure(), [['2026-09-30', '2026-09-30', 60]]);
  assert.deepEqual(ac(dir).s.state, s.state);
  const { state } = s;
  s.undo();
  s.undo();
  assert.deepEqual([sure(), s.state.meetings[id]!.day], [[['2026-09-30', '2026-09-30', 45]], '2026-08-31']);
  s.redo();
  s.redo();
  assert.deepEqual(s.state, state);
});

test('görev, toplantı ve proje silinince süre durur, bağlar diskte de kopmaz', () => {
  const { s, dir } = ac(), projectId = s.run({ type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' }).created!, id = gorev(s, 'Rapor', projectId);
  const m = s.run({ type: 'meeting.add', title: 'Haftalık', projectId, day: PZT, start: 600, duration: 30, repeat: 'weekly' }).created!;
  s.run({ type: 'work.finish', id, day: PZT, minutes: 60 });
  s.run({ type: 'work.meet', id: m, from: PZT, minutes: 30 });
  s.run({ type: 'task.remove', id });
  assert.deepEqual(satirlar(s).find((e) => e.title === 'Rapor')!.taskId, null);
  s.undo();
  assert.equal(satirlar(s).find((e) => e.title === 'Rapor')!.taskId, id, 'görev geri gelince bağı da gelir');
  s.run({ type: 'project.remove', id: projectId });
  assert.deepEqual(satirlar(s).map((e) => [e.title, e.minutes, e.projectId, e.projectName, e.taskId, e.meetingId]).sort(), [['Haftalık', 30, null, 'Motor ECU', null, null], ['Rapor', 60, null, 'Motor ECU', null, null]]);
  const once = s.state;
  s.close();
  assert.deepEqual([semasi(dir).kopuk, ac(dir).s.state], [[], once]);
});

test('geçmişte bir ana dönünce günlük de o hâle gelir, dönüş geri alınabilir', () => {
  const { s } = ac(), id = gorev(s, 'İş');
  s.run({ type: 'work.log', id, day: PZT, minutes: 60 });
  const satir = s.history()[0]!.id, o = s.state;
  s.run({ type: 'work.log', id, day: PZT, minutes: 300 });
  s.run({ type: 'work.day', day: PZT, kind: 'work', start: 510, end: 1110, rest: 60 });
  s.run({ type: 'work.mark', id: satirlar(s)[0]!.id, done: true });
  s.run({ type: 'task.remove', id });
  const son = s.state;
  s.rewind(satir);
  assert.deepEqual(s.state, o);
  s.undo();
  assert.deepEqual(s.state, son);
  assert.equal(dayStatus(dayWork(s.state, PZT)).text, '4 sa eksik');
});

test('yedekten dönünce günlük yedekteki hâline gelir, eski biçimdeki yedek de açılır', () => {
  const { s, dir } = ac(), dosya = path.join(klasor(), 'yedek.db');
  doldur(s);
  s.backupTo(dosya);
  const once = s.state;
  for (const e of satirlar(s)) s.run({ type: 'work.remove', id: e.id });
  s.restoreFrom(dosya);
  assert.deepEqual(s.state, once);
  assert.equal(satirlar(s).filter((e) => markOf(e, {}) === 'hand').length, 12);
  // Günlükten önceki sürümün yedeği.
  s.restoreFrom(path.join(eski('sema-1.3.0.sql'), 'asistan.db'));
  assert.deepEqual([Object.keys(s.state.tasks).length, s.state.workEntries], [2, {}]);
  s.run({ type: 'work.finish', id: 't2', day: PZT, minutes: 45 });
  s.close();
  assert.deepEqual(semasi(dir).kopuk, []);
});

test('yalnız günlüğü olan kayıt da her gün yedeklenir', () => {
  const { s } = ac();
  assert.equal(s.dailyBackup(), false);
  s.run({ type: 'work.day', day: PZT, kind: 'holiday' });
  assert.equal(s.dailyBackup(), true);
});

test('örnek veride yazılan süre kullanıcının günlüğüne karışmaz', () => {
  const dir = klasor(), kayitlar = new Records(dir, () => an(CARSAMBA, '18:00'));
  kayitlar.own.run({ type: 'work.add', day: PZT, title: 'Benim işim', minutes: 60 });
  kayitlar.setDemo(true);
  const ornek = Object.keys(kayitlar.store.state.workEntries).length;
  kayitlar.store.run({ type: 'work.add', day: PZT, title: 'Örnekte denenen', minutes: 60 });
  assert.equal(Object.keys(kayitlar.store.state.workEntries).length, ornek + 1);
  kayitlar.setDemo(false);
  assert.deepEqual(Object.values(kayitlar.store.state.workEntries).map((e) => e.title), ['Benim işim']);
  kayitlar.close();
  assert.equal(satirlar(ac(dir).s).length, 1);
});
