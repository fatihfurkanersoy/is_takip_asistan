import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Command } from '../../src/core/commands.ts';
import { emptyState, type State } from '../../src/core/model.ts';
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
