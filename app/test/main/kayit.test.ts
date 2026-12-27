import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { defaultSettings } from '../../src/core/settings.ts';
import { Records } from '../../src/main/records.ts';
import { inspectBackup, Store } from '../../src/main/store.ts';
import { Refusal } from '../../src/core/commands.ts';
import { emptyState, type Activity } from '../../src/core/model.ts';
import { an, gun, PZT } from '../core/yardim.ts';

const acik: Store[] = [], klasorler: string[] = [];
const klasor = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-test-'));
  klasorler.push(d);
  return d;
};
/** Saati testten ilerletilen depo. */
function ac(dir = klasor(), simdi = an(PZT, '09:50')) {
  const saat = { simdi };
  const s = Store.open(dir, { now: () => (saat.simdi += 1000) });
  acik.push(s);
  return { s, dir, saat };
}
after(() => {
  for (const s of acik) s.close();
  for (const d of klasorler) fs.rmSync(d, { recursive: true, force: true });
});
const proje = (s: Store, name: string) => s.run({ type: 'project.add', name, color: '#6de9c0', icon: 'chip' }).created!;
const is = (s: Store, title: string, projectId: string | null = null) => s.run({ type: 'task.add', title, projectId }).created!;
const isler = (s: Store) => Object.values(s.state.tasks).map((t) => t.title).sort();

test('kapanıp açılınca her şey yerindedir', () => {
  const { s, dir } = ac();
  assert.deepEqual(s.state, emptyState());
  const p = proje(s, 'Motor ECU');
  const t = is(s, 'Rapor', p);
  s.run({ type: 'step.add', id: t, group: null, titles: ['İlk', 'İkinci'] });
  const m = s.run({ type: 'meeting.add', title: 'Haftalık', projectId: p, day: PZT, start: 600, duration: 30, repeat: 'weekly', place: 'Toplantı odası' }).created!;
  s.run({ type: 'meeting.attend', id: m, day: PZT, done: true });
  s.run({ type: 'note.add', projectId: p, meetingId: m, day: PZT, title: 'Kararlar', text: 'İlk satır\nİkinci satır' });
  s.run({ type: 'section.add', projectId: p, title: 'Sürücü' });
  s.run({ type: 'wait.add', title: 'Yanıt', projectId: p });
  s.run({ type: 'message.add', projectId: p, text: 'Merhaba “dünya”', author: 'Eda', day: PZT, ref: null });
  s.run({ type: 'focus.set', id: t });
  const once = s.state;
  s.close();
  assert.deepEqual(ac(dir).s.state, once);
});

test('uygulama aniden kapansa da kaydedilen iş kaybolmaz', () => {
  const { s, dir } = ac();
  is(s, 'Yarıda kalan');
  // close() çağrılmadan ikinci bağlantı açılıyor.
  assert.deepEqual(isler(ac(dir).s), ['Yarıda kalan']);
});

test('reddedilen komut hiçbir şeyi değiştirmez', () => {
  const { s, dir } = ac();
  is(s, 'Bir');
  const once = s.state;
  assert.throws(() => s.run({ type: 'task.add', title: ' ', projectId: null }), Refusal);
  assert.equal(s.state, once);
  assert.equal(s.history().length, 1);
  s.close();
  assert.deepEqual(ac(dir).s.state, once);
});

test('geri al ve yinele çok adımlıdır, yeniden açılınca da sürer', () => {
  const { s, dir } = ac();
  is(s, 'A');
  is(s, 'B');
  is(s, 'C');
  s.undo();
  s.undo();
  assert.deepEqual(isler(s), ['A']);
  s.redo();
  assert.deepEqual(isler(s), ['A', 'B']);
  s.close();
  const { s: yeni } = ac(dir);
  assert.deepEqual([yeni.undoInfo.undo?.about, yeni.undoInfo.redo?.about], ['B', 'C']);
  yeni.redo();
  yeni.undo();
  yeni.undo();
  yeni.undo();
  assert.deepEqual(isler(yeni), []);
  assert.equal(yeni.undoInfo.undo, null);
  assert.throws(() => yeni.undo(), Refusal);
});

test('yeni bir işlem yinelemeyi kapatır', () => {
  const { s } = ac();
  is(s, 'A');
  s.undo();
  is(s, 'B');
  assert.equal(s.undoInfo.redo, null);
  assert.deepEqual(isler(s), ['B']);
});

test('yazarken kendiliğinden kaydedilen not geçmişte tek satırdır', () => {
  const { s, dir, saat } = ac(), p = proje(s, 'Motor ECU');
  const n = s.run({ type: 'note.add', projectId: p, day: PZT, text: 'Kar' }).created!;
  const yaz = (text: string) => s.run({ type: 'note.edit', id: n, text });
  yaz('Karar');
  yaz('Karar: 250 kbit');
  assert.equal(s.history().length, 2, 'proje ve not');
  saat.simdi += 3 * 3_600_000;
  yaz('Karar: 500 kbit');
  yaz('Karar: 500 kbit, onaylandı');
  assert.deepEqual(s.history().map((x) => x.text), ['Not güncellendi', 'Not kaydedildi', 'Proje eklendi'], 'saatler sonraki düzeltme ayrı satırdır');
  s.close();
  const { s: s2 } = ac(dir);
  s2.undo();
  assert.equal(s2.state.notes[n]!.text, 'Karar: 250 kbit');
  s2.undo();
  assert.equal(s2.state.notes[n], undefined);
  s2.redo();
  assert.equal(s2.state.notes[n]!.text, 'Karar: 250 kbit');
});

test('araya başka bir iş girdiyse not yeni satıra yazılır', () => {
  const { s } = ac(), p = proje(s, 'Motor ECU'), n = s.run({ type: 'note.add', projectId: p, day: PZT, text: 'Bir' }).created!;
  is(s, 'Rapor');
  s.run({ type: 'note.edit', id: n, text: 'Bir iki' });
  assert.deepEqual(s.history().map((x) => x.text), ['Not güncellendi', 'Hafta planına eklendi', 'Not kaydedildi', 'Proje eklendi']);
  s.undo();
  s.redo();
  s.run({ type: 'note.edit', id: n, text: 'Bir iki üç' });
  s.undo();
  assert.equal(s.state.notes[n]!.text, 'Bir iki', 'yinelenen satırın üstüne yazılmaz');
});

test('odak seçmek geri al sırasını bozmaz', () => {
  const { s } = ac();
  const a = is(s, 'A');
  is(s, 'B');
  s.run({ type: 'focus.set', id: a });
  s.undo();
  assert.deepEqual(isler(s), ['A']);
  assert.equal(s.state.app.app!.focus, a);
});

test('geri alınan iş odaktaysa odak boşalır', () => {
  const { s } = ac();
  s.run({ type: 'focus.set', id: is(s, 'A') });
  s.undo();
  assert.equal(s.state.app.app!.focus, null);
});

test('geçmişteki bir ana dönülür, dönüş de geri alınabilir', () => {
  const { s, saat } = ac();
  const p = proje(s, 'Batarya');
  is(s, 'Eski iş', p);
  s.run({ type: 'project.note', id: p, text: 'Geçen haftaki durum' });
  const oAn = s.state, kayit = s.history()[0]!.id;
  saat.simdi = an(gun(7), '09:00');
  s.run({ type: 'project.note', id: p, text: 'Yeni durum' });
  s.undo();
  s.redo();
  is(s, 'Yeni iş', p);
  s.run({ type: 'project.remove', id: p });
  s.rewind(kayit);
  assert.deepEqual(s.state, oAn);
  s.undo();
  assert.deepEqual(s.state, emptyState());
  s.undo();
  assert.equal(s.state.projects[p]!.note!.text, 'Yeni durum');
});

test('geçmişe dönmek, işlemleri tek tek geri almakla aynı yere varır; araya giren dış bilgi durur', () => {
  const { s, dir } = ac(), p = proje(s, 'Motor ECU'), q = proje(s, 'Batarya'), t = is(s, 'Rapor', p);
  const hareket = (text: string): Activity => ({ id: `gl:push:${q}`, projectId: q, kind: 'push', text, url: null, at: 1 });
  s.run({ type: 'task.edit', id: t, title: 'Rapor 2' });
  const hedef = s.history()[0]!.id, b = s.run({ type: 'section.add', projectId: p, title: 'Sürücü' }).created!;
  s.run({ type: 'task.edit', id: t, title: 'Rapor 3' });
  s.run({ type: 'task.move', id: t, sectionId: b });
  s.external([{ t: 'activities', id: `gl:push:${q}`, b: null, a: hareket('İlk') }]);
  const gecici = is(s, 'Eklenip silinen', p);
  s.run({ type: 'task.remove', id: gecici });
  s.run({ type: 'project.remove', id: p });
  s.external([{ t: 'activities', id: `gl:push:${q}`, b: { text: 'İlk' }, a: { text: 'Son' } }]);
  is(s, 'Sonradan', q);
  s.undo(); s.redo(); s.undo();
  const once = s.state, kopya = path.join(klasor(), 'asistan.db');
  s.backupTo(kopya);
  const tek = ac(path.dirname(kopya)).s;
  while (tek.undoInfo.undo?.about !== 'Rapor 2') tek.undo();
  s.rewind(hedef);
  assert.deepEqual(s.state, tek.state);
  assert.deepEqual([isler(s), s.state.tasks[t]!.title, s.state.activities[`gl:push:${q}`]!.text, Object.keys(s.state.sections)], [['Rapor 2'], 'Rapor 2', 'Son', []]);
  s.undo();
  assert.deepEqual(s.state, once);
  s.close();
  assert.deepEqual(ac(dir).s.state, once, 'diskte de aynıdır');
});

test('geçmiş en yeniden eskiye listelenir ve sayfalanır', () => {
  const { s } = ac();
  for (const t of ['A', 'B', 'C']) is(s, t);
  assert.deepEqual(s.history({ limit: 2 }).map((h) => h.about), ['C', 'B']);
  assert.deepEqual(s.history({ limit: 2, before: s.history()[1]!.id }).map((h) => h.about), ['A']);
});

test('geçmişte verilen andan önceki son işlem bulunur', () => {
  const { s, saat } = ac();
  is(s, 'Pazartesi');
  saat.simdi = an(gun(3));
  is(s, 'Perşembe');
  assert.deepEqual(s.history({ until: an(gun(1)), limit: 1 }).map((h) => h.about), ['Pazartesi']);
  assert.deepEqual(s.history({ until: an(gun(-1)), limit: 1 }), []);
});

const hareket = (projectId: string): Activity => ({ id: 'gl1', projectId, kind: 'push', text: 'gönderim', url: null, at: 5 });

test('dışarıdan okunan bilgi geçmişe yazılmaz ve geri almadan etkilenmez', () => {
  const { s, dir } = ac();
  const p = proje(s, 'Telemetri');
  s.external([{ t: 'activities', id: 'gl1', b: null, a: hareket(p) }]);
  assert.equal(s.history().length, 1);
  is(s, 'A');
  s.undo();
  assert.ok(s.state.activities.gl1);
  s.close();
  assert.ok(ac(dir).s.state.activities.gl1);
});

test('dış bilgi bağlanmış projenin eklenmesi de geri alınabilir', () => {
  const { s } = ac();
  const p = proje(s, 'Telemetri');
  s.external([{ t: 'activities', id: 'gl1', b: null, a: hareket(p) }]);
  s.undo();
  assert.deepEqual(s.state, emptyState());
});

test('ayarlar ve küçük bilgiler saklanır', () => {
  const { s, dir } = ac();
  s.setMeta('deneme', { a: [1, 2] });
  s.close();
  const { s: yeni } = ac(dir);
  assert.deepEqual(yeni.getMeta('deneme'), { a: [1, 2] });
  assert.equal(yeni.getMeta('yok'), undefined);
});

test('dinleyenler her değişikliği sıra numarası ve güncel geri al bilgisiyle alır', () => {
  const { s } = ac(), gelen: [number, number, string | undefined][] = [];
  s.onChange((changes) => gelen.push([s.rev, changes.length, s.undoInfo.undo?.about]));
  is(s, 'A');
  is(s, 'B');
  s.undo();
  s.external([{ t: 'activities', id: 'gl2', b: null, a: { ...hareket('x'), id: 'gl2', projectId: null } }]);
  assert.deepEqual(gelen, [[1, 1, 'A'], [2, 1, 'B'], [3, 1, 'A'], [4, 1, 'A']]);
  assert.equal(s.run({ type: 'focus.set', id: null }).rev, 4, 'değişiklik yoksa sıra ilerlemez');
});

test('dinleyenlerden biri hata verse de işlem kaydedilmiş sayılır, ötekiler haberi alır', () => {
  const dir = klasor(), sorunlar: string[] = [], gelen: [number, string | undefined][] = [];
  let simdi = an(PZT, '09:50');
  const s = Store.open(dir, { now: () => (simdi += 1000), log: (yer, hata) => sorunlar.push(`${yer}: ${(hata as Error).message}`) });
  acik.push(s);
  s.onChange(() => { throw Error('pencere kapandı'); });
  s.onChange(() => gelen.push([s.rev, s.undoInfo.undo?.about]));
  const r = s.run({ type: 'task.add', title: 'Bir', projectId: null });
  assert.deepEqual([r.rev, r.changes.length, r.undo.undo?.about, isler(s)], [1, 1, 'Bir', ['Bir']], 'arayüz sonucu ve sırayı alır, aynı işi yeniden eklemez');
  s.undo();
  s.redo();
  s.external([{ t: 'activities', id: 'gl2', b: null, a: { ...hareket('x'), id: 'gl2', projectId: null } }]);
  s.rewind(s.history().at(-1)!.id);
  assert.deepEqual(gelen.map(([rev]) => rev), [1, 2, 3, 4], 'dönülen an şimdikiyle aynıysa haber yoktur');
  assert.deepEqual(sorunlar, Array(4).fill('kayıt sonrası: pencere kapandı'), 'hata yalnız günlüğe yazılır');
  s.close();
  assert.deepEqual(isler(ac(dir).s), ['Bir']);
});

test('diske yazılamayan işlem iz bırakmaz: kayıt, geçmiş ve geri alma sırası aynı kalır', () => {
  const { s, dir } = ac(), p = proje(s, 'Motor ECU'), n = s.run({ type: 'note.add', projectId: p, day: PZT, text: 'Bir' }).created!, gelen: number[] = [];
  is(s, 'A');
  is(s, 'B');
  s.undo();
  s.onChange(() => gelen.push(s.rev));
  const hal = () => structuredClone([s.state, s.rev, s.undoInfo, s.history(), s.getMeta('deneme')]), once = hal(), ilk = s.history().at(-1)!.id;
  // Hata, satırlar yazıldıktan sonra geçmişe yazarken çıkar: ikisi birlikte geri alınmalıdır.
  const disk = new DatabaseSync(path.join(dir, 'asistan.db'));
  disk.exec(`CREATE TRIGGER dolu BEFORE INSERT ON journal BEGIN SELECT RAISE(ABORT, 'disk dolu'); END;
    CREATE TRIGGER dolu2 BEFORE INSERT ON activities BEGIN SELECT RAISE(ABORT, 'disk dolu'); END;`);
  const dene: (() => unknown)[] = [
    () => is(s, 'C'), () => s.run({ type: 'note.edit', id: n, text: 'İki' }), () => s.run({ type: 'project.remove', id: p }),
    () => s.undo(), () => s.redo(), () => s.rewind(ilk), () => s.external([{ t: 'activities', id: 'gl1', b: null, a: hareket(p) }]),
  ];
  for (const x of dene) {
    assert.throws(x, /disk dolu/);
    assert.deepEqual(hal(), once, String(x));
  }
  assert.deepEqual(gelen, [], 'yazılmayan işlem kimseye duyurulmaz');
  s.close();
  assert.deepEqual(ac(dir).s.state, once[0], 'diskte de yarım kayıt yoktur');
  const { s: yeni } = ac(dir);
  disk.exec('DROP TRIGGER dolu; DROP TRIGGER dolu2;');
  disk.close();
  yeni.redo();
  is(yeni, 'C');
  assert.deepEqual([isler(yeni), yeni.undoInfo.undo?.about, yeni.undoInfo.redo], [['A', 'B', 'C'], 'C', null], 'yer açılınca kaldığı yerden sürer');
});

test('yazılmakta olan not diske yazılamazsa son yazılan metin ve geçmiş satırı durur', () => {
  const { s, dir } = ac(), n = s.run({ type: 'note.add', projectId: null, day: PZT, text: 'Bir' }).created!, hal = () => structuredClone([s.state, s.rev, s.history()]), once = hal();
  const disk = new DatabaseSync(path.join(dir, 'asistan.db'));
  disk.exec(`CREATE TRIGGER dolu BEFORE UPDATE ON journal BEGIN SELECT RAISE(ABORT, 'disk dolu'); END`);
  assert.throws(() => s.run({ type: 'note.edit', id: n, text: 'Bir iki' }), /disk dolu/);
  assert.deepEqual(hal(), once);
  disk.exec('DROP TRIGGER dolu');
  disk.close();
  s.run({ type: 'note.edit', id: n, text: 'Bir iki' });
  s.undo();
  assert.deepEqual([Object.keys(s.state.notes), s.history().length], [[], 2], 'not yine tek satırdır');
});

const yedekler = (dir: string) => (fs.existsSync(path.join(dir, 'yedekler')) ? fs.readdirSync(path.join(dir, 'yedekler')).sort() : []);

test('günde bir yedek alınır, en yeni 30 tanesi kalır', () => {
  const { s, dir, saat } = ac();
  assert.equal(s.dailyBackup(), false, 'yedeklenecek kayıt yok, gün tamamlanmış sayılmaz');
  assert.deepEqual(yedekler(dir), [], 'boş kayıt yedeklenmez');
  is(s, 'A');
  assert.equal(s.dailyBackup(), true);
  assert.equal(s.dailyBackup(), true, 'bugünkü zaten duruyor');
  assert.deepEqual(yedekler(dir), ['asistan-2026-12-21.db']);
  for (let i = 1; i <= 32; i++) {
    saat.simdi = an(gun(i));
    s.dailyBackup();
  }
  assert.equal(yedekler(dir).length, 30);
  assert.equal(yedekler(dir).at(-1), 'asistan-2027-01-22.db');
  assert.deepEqual(inspectBackup(path.join(dir, 'yedekler', 'asistan-2027-01-22.db')), { projects: 0, tasks: 1, meetings: 0 });
});

test('yedekten dönülür, dönmeden önceki hâl de saklanır', () => {
  const { s, dir } = ac();
  is(s, 'Eski');
  const dosya = path.join(dir, 'elle.db');
  s.backupTo(dosya);
  is(s, 'Yeni');
  s.restoreFrom(dosya);
  assert.deepEqual(isler(s), ['Eski']);
  is(s, 'Dönüşten sonra');
  assert.deepEqual(isler(s), ['Dönüşten sonra', 'Eski']);
  assert.ok(yedekler(dir).some((f) => f.startsWith('donus-oncesi-')));
});

test('kullanımdaki kayıt dosyası yedek diye seçilemez, hiçbir iş kaybolmaz', () => {
  const { s, dir } = ac();
  is(s, 'Diske yerleşmiş');
  s.close();
  const { s: acikKayit } = ac(dir);
  is(acikKayit, 'Yeni yazılmış');
  assert.throws(() => acikKayit.inspect(acikKayit.file), (e) => e instanceof Refusal && /şu an kullandığın/.test(e.message));
  assert.throws(() => acikKayit.restoreFrom(path.join(dir, '.', 'ASISTAN.db')), Refusal);
  assert.deepEqual(isler(acikKayit), ['Diske yerleşmiş', 'Yeni yazılmış']);
  assert.deepEqual(yedekler(dir), [], 'reddedilen dönüş yedek de bırakmaz');
});

test('başka bir Asistan’ın açık kayıt dosyasına dönülünce önizlemedeki işlerin hepsi gelir', () => {
  const { s: baska } = ac(), { s } = ac();
  is(baska, 'Bir');
  is(baska, 'İki');
  assert.equal(s.inspect(baska.file).tasks, 2);
  s.restoreFrom(baska.file);
  assert.deepEqual(isler(s), ['Bir', 'İki']);
  is(baska, 'Üç');
  assert.equal(isler(baska).length, 3, 'seçilen dosya kullanılmaya devam eder');
});

/** Yedek dosyasındaki işlerin adları. */
const icinde = (dosya: string) => {
  const db = new DatabaseSync(dosya, { readOnly: true });
  try {
    return db.prepare('SELECT title FROM tasks ORDER BY title').all().map((r) => r.title);
  } finally {
    db.close();
  }
};

test('aynı dakikada iki kez dönülürse iki güvenlik yedeği de durur', () => {
  const { s, dir } = ac(), elle = path.join(dir, 'elle.db');
  is(s, 'A');
  s.backupTo(elle);
  is(s, 'B');
  s.restoreFrom(elle);
  is(s, 'C');
  s.restoreFrom(elle);
  assert.deepEqual(yedekler(dir), ['donus-oncesi-2026-12-21-0950-2.db', 'donus-oncesi-2026-12-21-0950.db']);
  assert.deepEqual(yedekler(dir).map((f) => icinde(path.join(dir, 'yedekler', f))), [['A', 'C'], ['A', 'B']]);
});

test('yanlış yedeğe dönülünce güvenlik yedeğiyle hemen vazgeçilir', () => {
  const { s, dir } = ac(), elle = path.join(dir, 'elle.db');
  is(s, 'Eski');
  s.backupTo(elle);
  is(s, 'Bugünkü emek');
  s.restoreFrom(elle);
  s.restoreFrom(path.join(dir, 'yedekler', yedekler(dir)[0]!));
  assert.deepEqual(isler(s), ['Bugünkü emek', 'Eski']);
});

test('Asistan’a ait olmayan dosya yedek diye yüklenmez', () => {
  const { s, dir } = ac();
  is(s, 'Kalsın');
  const metin = path.join(dir, 'x.db'), baska = path.join(dir, 'y.db');
  fs.writeFileSync(metin, 'merhaba');
  const db = new DatabaseSync(baska);
  db.exec('create table a(b)');
  db.close();
  for (const f of [metin, baska]) assert.throws(() => s.restoreFrom(f), Refusal);
  assert.deepEqual(isler(s), ['Kalsın']);
});

test('bozulan kayıt dosyası son yedekten kurtarılır, bozuk dosya silinmez', () => {
  const { s, dir } = ac();
  is(s, 'Yedekteki');
  s.dailyBackup();
  s.close();
  const dosya = path.join(dir, 'asistan.db');
  fs.writeFileSync(dosya, Buffer.alloc(8192, 7));
  const { s: yeni } = ac(dir);
  assert.deepEqual(isler(yeni), ['Yedekteki']);
  assert.match(yeni.recovered!, /21 Aralık/);
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith('asistan-bozuk-')));
});

test('aynı dakikada yeniden bozulan dosya öncekinin üzerine yazılmaz', () => {
  const dir = klasor(), dosya = path.join(dir, 'asistan.db');
  for (const bayt of [1, 2]) {
    fs.writeFileSync(dosya, Buffer.alloc(8192, bayt));
    ac(dir).s.close();
  }
  const bozuk = fs.readdirSync(dir).filter((f) => /^asistan-bozuk-.*\.db$/.test(f));
  assert.deepEqual(bozuk.map((f) => fs.readFileSync(path.join(dir, f))[0]).sort(), [1, 2]);
});

const silinen = { id: 'm2', projectId: 'p1', title: 'Eski toplantı', day: PZT, start: 600, duration: 30, repeat: null, until: null, skips: [], createdAt: 2 };
/** 1.2.0 ile doldurulmuş klasör. */
function surum120() {
  const dir = klasor(), db = new DatabaseSync(path.join(dir, 'asistan.db'));
  db.exec(fs.readFileSync(new URL('./sema-1.2.0.sql', import.meta.url), 'utf8'));
  db.exec(`
    INSERT INTO projects VALUES ('p1', 'Motor ECU', '#ff7b61', 'chip', 1, NULL, '["ecu"]', '[]', NULL, NULL, 1);
    INSERT INTO sections VALUES ('b1', 'p1', 'Can hattı', 1);
    INSERT INTO tasks VALUES ('t1', 'p1', 'b1', 'Rapor', '${PZT}', '${PZT}', NULL, NULL, 1, NULL, '[]', NULL, 1);
    INSERT INTO meetings VALUES ('m1', 'p1', 'Haftalık', '${PZT}', 600, 30, 'weekly', NULL, '[]', 1);
    INSERT INTO messages VALUES ('r1', 'p1', 'Düzenek hazır', 'Ahmet', '${PZT}', 'https://sohbet.test/channel/genel?msg=abcde1', 1);
    UPDATE app SET focus = 't1';`);
  db.prepare('INSERT INTO journal (at, kind, ref, text, about, undoable, changes) VALUES (?, ?, NULL, ?, ?, 1, ?)')
    .run(an(PZT, '09:00'), 'do', 'Toplantı silindi', 'Eski toplantı', JSON.stringify([{ t: 'meetings', id: 'm2', b: silinen, a: null }]));
  db.close();
  return dir;
}

test('1.2.0’ın kayıtları yükselir: hiçbir şey kaybolmaz, eski geçmiş geri alınabilir', () => {
  const dir = surum120(), { s } = ac(dir);
  assert.deepEqual(s.state.sections.b1, { id: 'b1', projectId: 'p1', title: 'Can hattı', pos: 1, link: null });
  assert.deepEqual([s.state.messages.r1!.text, s.state.messages.r1!.reader, s.state.tasks.t1!.declined], ['Düzenek hazır', null, null], 'mesajın hesabı ve istenmeyen iş uydurulmaz');
  assert.deepEqual([s.state.meetings.m1!.place, s.state.meetings.m1!.attended], [null, null]);
  assert.deepEqual([s.state.tasks.t1!.title, s.state.app.app!.focus, s.state.notes], ['Rapor', 't1', {}]);
  s.undo();
  assert.deepEqual(s.state.meetings.m2, { ...silinen, place: null, attended: null }, 'eski geçmişte olmayan alanlar boş gelir');
  s.run({ type: 'note.add', projectId: 'p1', meetingId: 'm2', day: PZT, title: '', text: 'Karar: hat değişecek' });
  const once = s.state;
  s.close();
  assert.deepEqual(ac(dir).s.state, once);
});

/** Yeni sürümün ilk açılışı. */
const guncelle = (dir: string, simdi: number) => {
  const s = Store.open(dir, { now: () => simdi, updating: true });
  acik.push(s);
  return s;
};

test('güncellemede kayıtlar, yeni sürüm onlara dokunmadan yedeklenir', () => {
  const dir = surum120(), s = guncelle(dir, an(PZT, '09:50')), [ad] = yedekler(dir), dosya = path.join(dir, 'yedekler', ad!);
  assert.equal(ad, 'guncelleme-oncesi-2026-12-21-0950.db');
  assert.equal(s.updated, true);
  const yedek = new DatabaseSync(dosya, { readOnly: true });
  assert.deepEqual({ ...yedek.prepare('PRAGMA user_version').get() }, { user_version: 1 }, 'yedek eski sürümün kendi biçiminde');
  yedek.close();
  is(s, 'Güncellemeden sonra');
  s.restoreFrom(dosya);
  assert.deepEqual(isler(s), ['Rapor'], 'o hâle dönülebilir');
  assert.equal(ac(dir).s.updated, false, 'sonraki açılış güncelleme değildir');
});

test('güncelleme yedeklerinin son onu durur, günlük yedeklere dokunulmaz', () => {
  const { s, dir } = ac();
  is(s, 'A');
  s.dailyBackup();
  s.close();
  for (let i = 1; i <= 12; i++) guncelle(dir, an(gun(i))).close();
  const [gunluk, ...ad] = yedekler(dir);
  assert.equal(gunluk, 'asistan-2026-12-21.db');
  assert.deepEqual([ad.length, ad[0]!.slice(0, 28), ad.at(-1)!.slice(0, 28)], [10, 'guncelleme-oncesi-2026-12-24', 'guncelleme-oncesi-2027-01-02']);
});

test('yedeklenecek kayıt yoksa ya da yedek alınamazsa güncelleme yine açılır', () => {
  const bos = klasor();
  assert.equal(guncelle(bos, an(PZT)).updated, false, 'ilk kurulum');
  assert.equal(guncelle(bos, an(PZT)).updated, false, 'hiç kullanılmamış');
  assert.deepEqual(yedekler(bos), []);
  const { s, dir } = ac();
  is(s, 'A');
  s.close();
  // Yedek klasörünün yerinde bir dosya var, yazılamaz.
  fs.writeFileSync(path.join(dir, 'yedekler'), '');
  assert.deepEqual(isler(guncelle(dir, an(PZT))), ['A']);
});

test('daha yeni sürümün kaydı açılmaz ve değiştirilmez', () => {
  const { s, dir } = ac();
  is(s, 'A');
  s.close();
  const dosya = path.join(dir, 'asistan.db');
  const db = new DatabaseSync(dosya);
  db.exec('pragma user_version = 999');
  db.close();
  const once = fs.readFileSync(dosya);
  assert.throws(() => Store.open(dir), /daha yeni/);
  assert.deepEqual(fs.readFileSync(dosya), once);
});

test('veri klasöründeki “ornek” klasörü kullanıcınındır, örnek veriler ona dokunmaz', () => {
  const dir = klasor(), dosya = path.join(dir, 'ornek', 'notlarım.txt'), ac = () => new Records(dir, () => an(PZT));
  fs.mkdirSync(path.dirname(dosya));
  fs.writeFileSync(dosya, 'benim');
  ac().close();
  assert.equal(fs.readFileSync(dosya, 'utf8'), 'benim', 'örnek hiç açılmadan kapandı');
  const r = ac(), once = fs.readdirSync(dir).sort();
  r.setDemo(true);
  assert.ok(Object.keys(r.store.state.tasks).length > 5);
  r.store.run({ type: 'task.add', title: 'Örnekte denenen', projectId: null });
  assert.deepEqual(fs.readdirSync(dir).sort(), once, 'örnek veriler diske yazılmaz');
  r.setDemo(false);
  assert.deepEqual(r.store.state, emptyState());
  r.setDemo(true);
  assert.ok(!isler(r.store).includes('Örnekte denenen'), 'örnek her açılışta baştan başlar');
  r.close();
  assert.deepEqual(fs.readdirSync(path.dirname(dosya)), ['notlarım.txt']);
});

test('dönüş yarıda kalırsa örnek kayıtlar açık kalır, ekran başka kayda yazmaz', () => {
  const dir = klasor(), r = new Records(dir, () => an(PZT)), bozuk = path.join(dir, 'x.db');
  fs.writeFileSync(bozuk, 'merhaba');
  r.setDemo(true);
  assert.throws(() => r.restore(bozuk), Refusal);
  assert.equal(r.demo, true);
  r.close();
});

test('eski sürümün yeşili çelik mavisine döner, kullanıcının sonradan seçtiği yeşil durur', () => {
  const dir = klasor(), ac = () => new Records(dir, () => an(PZT));
  const eski = ac();
  eski.own.setMeta('settings', { ...defaultSettings, accent: '#71ebc4', lead: 15 });
  eski.close();
  const r = ac();
  assert.deepEqual([r.settings.accent, r.settings.lead], ['#7e9fd0', 15]);
  r.saveSettings({ accent: '#71ebc4' });
  r.close();
  const son = ac();
  assert.equal(son.settings.accent, '#71ebc4');
  son.close();
});

test('ilk kurulum yalnız kayıt dosyası ilk kez oluşunca başlar, kaldığı adımı hatırlar ve bitince bir daha açılmaz', () => {
  const dir = klasor(), ac = () => new Records(dir, () => an(PZT)), birak = (r: Records) => (r.close(), r);
  const r = ac();
  assert.equal(r.setup, 'gitlab');
  r.setDemo(true);
  assert.equal(r.setup, null, 'örnek veriler gezilirken kurulum görünmez');
  r.setDemo(false);
  assert.equal(r.setup, 'gitlab', 'kendi kayıtlarına dönünce sürer');
  r.keepSetup('projects');
  birak(r);
  const yarim = ac();
  assert.equal(yarim.setup, 'projects', 'yarıda kalan kurulum yeniden açılınca aynı adımdadır');
  yarim.keepSetup(null);
  // Kullanıcı bütün projelerini silse de kayıt boş kalsa da kurulum dönmez.
  const p = yarim.store.run({ type: 'project.add', name: 'Pompa', color: '#6de9c0', icon: 'chip' }).created!;
  yarim.store.run({ type: 'project.remove', id: p });
  assert.equal(yarim.setup, null);
  birak(yarim);
  assert.equal(birak(ac()).own.fresh, false);
  const son = ac();
  assert.equal(son.setup, null);
  birak(son);
});

test('boş duran eski kayıt, yedekten dönüş, silinen ve bozulan kayıt dosyası ilk kurulum sayılmaz', () => {
  const kurulum = (dir: string) => {
    const r = new Records(dir, () => an(PZT));
    try {
      return r.setup;
    } finally {
      r.close();
    }
  };
  // Eski sürümün hiç kayıt girilmemiş dosyası: işareti yoktur.
  const bos = klasor();
  Store.open(bos).close();
  assert.equal(kurulum(bos), null);

  // Dosya silinmiş ama yedekler duruyor.
  const silinen = klasor();
  fs.mkdirSync(path.join(silinen, 'yedekler'));
  assert.equal(kurulum(silinen), null);

  const bozulan = klasor();
  fs.writeFileSync(path.join(bozulan, 'asistan.db'), 'çöp '.repeat(2000));
  assert.equal(kurulum(bozulan), null);

  // Yedek kurulum sürerken alındıysa içinde işareti de vardır.
  const dir = klasor(), r = new Records(dir, () => an(PZT)), yedek = path.join(dir, 'elle.db');
  r.own.backupTo(yedek);
  r.keepSetup(null);
  r.restore(yedek);
  assert.equal(r.setup, null);
  // Bilinmeyen bir adım saklanmaz, okunmaz.
  r.keepSetup('baska' as 'ai');
  assert.equal(r.setup, null);
  r.own.setMeta('setup', 'baska');
  assert.equal(r.setup, null);
  r.close();
});
