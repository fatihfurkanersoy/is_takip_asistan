import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Command } from '../../src/core/commands.ts';
import { emptyState, type State } from '../../src/core/model.ts';
import { Records } from '../../src/main/records.ts';
import { ReminderWatch, type ReminderMemory } from '../../src/main/reminder.ts';
import { an, baglam, gun, PZT, yap } from '../core/yardim.ts';

/** Saati ve kayıtları testten değişen hatırlatıcı. */
function kur(memory?: ReminderMemory) {
  const d = { state: emptyState() as State, now: an(PZT, '09:40'), lead: 10, memory };
  const w = new ReminderWatch({
    state: () => d.state, now: () => d.now, lead: () => d.lead, load: () => d.memory, save: (m) => (d.memory = structuredClone(m)),
  });
  const komut = (c: Command) => {
    const r = yap(d.state, c, baglam(PZT, '09:00'));
    d.state = r.state;
    return r.created!;
  };
  const ekle = (title: string, start: number, duration = 30, day = PZT) => komut({ type: 'meeting.add', title, projectId: null, day, start, duration });
  const saat = (s: string, day = PZT) => {
    d.now = an(day, s);
    return w.check().map((r) => [r.title, r.left]);
  };
  return { d, w, komut, ekle, saat, acik: () => w.open.map((r) => [r.title, r.left]) };
}

test('uyarı 10 dakika kala bir kez çıkar, kapatılana kadar açık kalır', () => {
  const { w, ekle, saat, acik } = kur();
  ekle('Batarya', 600);
  assert.deepEqual(saat('09:49'), []);
  assert.deepEqual(saat('09:50'), [['Batarya', 10]]);
  assert.deepEqual(saat('09:51'), [], 'ikinci kez yeni sayılmaz');
  assert.deepEqual(acik(), [['Batarya', 9]], 'kalan süre ilerler');
  w.dismiss(w.open[0]!.key);
  assert.deepEqual(acik(), []);
  assert.deepEqual(saat('09:55'), []);
});

test('ertelenen uyarı beş dakika sonra kalan süreyle yeniden çıkar', () => {
  const { w, ekle, saat, acik } = kur();
  ekle('Batarya', 600);
  saat('09:50');
  w.snooze(w.open[0]!.key);
  assert.deepEqual(acik(), []);
  assert.deepEqual(saat('09:54'), []);
  assert.deepEqual(saat('09:55'), [['Batarya', 5]]);
  w.snooze(w.open[0]!.key);
  assert.deepEqual(saat('10:00'), [['Batarya', 0]]);
});

test('toplantı bitince açık uyarı kendiliğinden kapanır, ertelenen uyarı çıkmaz', () => {
  const { w, ekle, saat, acik } = kur();
  ekle('Kısa', 600, 15);
  ekle('Uzun', 600, 60);
  saat('09:50');
  w.snooze(w.open.find((r) => r.title === 'Kısa')!.key, 30);
  saat('10:20');
  assert.deepEqual(acik(), [['Uzun', -20]]);
  saat('11:00');
  assert.deepEqual(acik(), []);
});

test('silinen ya da saati değişen toplantının açık uyarısı kapanır', () => {
  const { komut, ekle, saat, acik } = kur();
  const a = ekle('Silinecek', 600), b = ekle('Kayacak', 600);
  saat('09:50');
  komut({ type: 'meeting.remove', id: a });
  komut({ type: 'meeting.edit', id: b, start: 660 });
  assert.deepEqual(saat('09:51'), []);
  assert.deepEqual(acik(), []);
  assert.deepEqual(saat('10:50'), [['Kayacak', 10]]);
});

test('uygulama yeniden açılınca gösterilen uyarı tekrarlanmaz, ertelenen unutulmaz', () => {
  const ilk = kur();
  ilk.ekle('Bir', 600);
  ilk.ekle('İki', 600);
  ilk.saat('09:50');
  ilk.w.snooze(ilk.w.open.find((r) => r.title === 'İki')!.key);
  const sonra = kur(ilk.d.memory);
  sonra.d.state = ilk.d.state;
  assert.deepEqual(sonra.saat('09:52'), []);
  assert.deepEqual(sonra.saat('09:55'), [['İki', 5]]);
});

test('yedekten dönünce gösterilen ve ertelenen uyarılar yedekteki gibidir', () => {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-uyari-'));
  let now = an(PZT, '09:40');
  const records = new Records(klasor, () => now), { own } = records, yedek = (ad: string) => path.join(klasor, `${ad}.db`);
  const w = new ReminderWatch({ state: () => own.state, now: () => now, lead: () => 10, load: () => own.getMeta('reminders'), save: (m) => own.setMeta('reminders', m) });
  records.onRestore(() => w.reload());
  const bak = (s: string) => { now = an(PZT, s); return w.check().map((r) => r.title); };
  try {
    own.run({ type: 'meeting.add', title: 'Batarya', projectId: null, day: PZT, start: 600, duration: 60 });
    own.backupTo(yedek('önce'));
    assert.deepEqual(bak('09:50'), ['Batarya']);
    own.backupTo(yedek('gösterilmiş'));
    w.snooze(w.open[0]!.key);
    own.backupTo(yedek('ertelenmiş'));
    records.restore(yedek('önce'));
    assert.deepEqual([w.open.length, bak('09:51')], [0, ['Batarya']], 'o kayıtlarda henüz gösterilmemişti');
    records.restore(yedek('gösterilmiş'));
    assert.deepEqual([bak('09:52'), bak('09:56')], [[], []], 'ikinci kez gösterilmez');
    records.restore(yedek('ertelenmiş'));
    assert.deepEqual([bak('09:54'), bak('09:55'), bak('09:56')], [[], ['Batarya'], []], 'ertelenen, vaktinde bir kez çıkar');
    fs.writeFileSync(yedek('bozuk'), 'merhaba');
    assert.throws(() => records.restore(yedek('bozuk')));
    assert.deepEqual([w.open.length, bak('09:57')], [1, []], 'dönüş başarısızsa açık uyarı da durur');
  } finally {
    records.close();
    fs.rmSync(klasor, { recursive: true, force: true });
  }
});

test('hatırlatma belleği eski günleri taşımaz', () => {
  const { d, ekle, saat } = kur();
  for (let i = 0; i < 5; i++) {
    ekle('Gün ' + i, 600, 30, gun(i));
    saat('09:55', gun(i));
  }
  assert.equal(d.memory!.sent.length, 2, 'yalnız dün ve bugün kalır');
});

test('kayıtlar değişmedikçe diske yazılmaz', () => {
  const { d, ekle, saat } = kur();
  ekle('Bir', 600);
  saat('09:50');
  const once = d.memory;
  saat('09:51');
  assert.equal(d.memory, once);
});
