import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Command } from '../../src/core/commands.ts';
import type { Day } from '../../src/core/dates.ts';
import { emptyState, type State } from '../../src/core/model.ts';
import { defaultSettings, firstSettings, patchSettings, readSettings, storedSettings } from '../../src/core/settings.ts';
import { worksBetween } from '../../src/core/work.ts';
import { axisOf, buckets, levelOf, overtime, workStats, yearGrid } from '../../src/core/work-stats.ts';
import { yap as uygula } from './yardim.ts';
import { cagi, CARSAMBA, onGun, projesi, satir } from './calisma-ornek.ts';

const sirala = (s: State, ...k: Command[]) => k.reduce((x, c) => uygula(x, c, cagi()).state, s);
const gunler = (s: State) => worksBetween(s, '2026-12-14', CARSAMBA);
const ozet = (s: State) => workStats(s, gunler(s));

test('örnek on günün toplamları tutar', () => {
  const o = ozet(onGun());
  assert.deepEqual([o.known, o.works, o.unknown], [66 * 60 + 40, 17, 1]);
  assert.deepEqual([o.net, o.netDays, o.missing, o.over], [65 * 60 + 30, 7, 6 * 60, 0]);
  assert.deepEqual([o.noHours, o.leave, o.holiday], [1, 1, 1]);
  assert.deepEqual(o.waiting, { count: 5, known: 11 * 60 + 15, unknown: 1, changed: 0 });
  assert.deepEqual([o.proven, o.hand], [0, o.known - o.waiting.known], 'GitLab’da karşılığı bilinmeyen işaret doğrulanmış sayılmaz');
  assert.deepEqual(o.projects.map((p) => [p.name, p.minutes]), [
    ['Sensör Kartı', 1035], ['Motor ECU', 990], ['Telemetri', 645], ['Batarya', 600], ['Test Standı', 450], ['Planlayıcı', 280],
  ]);
  assert.deepEqual(o.jobs.slice(0, 5).map((j) => [j.title, j.minutes, j.days]), [
    ['Sensör kartı yerleşimi', 540, 1], ['Dayanım testi raporu', 450, 1], ['Kayıt sunucusunu kurma', 345, 1], ['Saha testine hazırlık', 300, 2], ['Saha testine katılım', 300, 1],
  ]);
});

test('fazla yazılan gün, eksik kalan günü gizlemez', () => {
  const s = sirala(onGun(), { type: 'work.add', day: '2026-12-19', title: 'Fazla', minutes: 360 }), o = ozet(s);
  assert.deepEqual([o.missing, o.over], [360, 360]);
});

test('mesaisi bilinmeyen günün işleri toplamda durur, karşılaştırmaya girmez', () => {
  const s = sirala(onGun(), { type: 'work.day', day: '2026-12-16', kind: 'work', start: 510, end: null, rest: null }), o = ozet(s);
  assert.deepEqual([o.known, o.net, o.netDays, o.missing, o.noHours], [4000, 3390, 6, 360, 2]);
});

test('projesiz ve projesi silinmiş işler kaybolmaz', () => {
  const s0 = onGun(), s = sirala(s0, { type: 'work.add', day: CARSAMBA, title: 'Projesiz iş', minutes: 600 }, { type: 'project.remove', id: projesi(s0, 'Telemetri') }), o = ozet(s);
  assert.deepEqual([o.projects.at(-1)!.name, o.projects.at(-1)!.minutes], [null, 600]);
  assert.deepEqual(o.projects.find((p) => p.name === 'Telemetri'), { id: null, name: 'Telemetri', minutes: 645, works: 2, unknown: 0 });
});

test('aynı görevin günleri adı düzeltilse de tek iştir', () => {
  const s0 = sirala(emptyState(), { type: 'task.add', title: 'Rapor', projectId: null }), id = Object.keys(s0.tasks)[0]!;
  const s1 = sirala(s0, { type: 'work.log', id, day: '2026-12-22', minutes: 60 }, { type: 'work.log', id, day: CARSAMBA, minutes: 30 });
  const s = sirala(s1, { type: 'work.edit', id: satir(s1, CARSAMBA, 'Rapor').id, title: 'Rapor, son hâli' }, { type: 'work.add', day: CARSAMBA, title: 'Başka', minutes: 15 });
  assert.deepEqual(ozet(s).jobs.map((j) => [j.title, j.minutes, j.days]), [['Rapor, son hâli', 90, 2], ['Başka', 15, 1]]);
});

test('görevi ve adı ayrı satırlarda eşleşen iş birleşince hiçbir süre kaybolmaz', () => {
  const s0 = sirala(emptyState(), { type: 'task.add', title: 'Rapor', projectId: null }), id = Object.keys(s0.tasks)[0]!;
  // Serbest satır görevin yeni adıyla, bugünün satırı eski adıyla durur. İkisini dünkü satır bağlar.
  const s1 = sirala(s0, { type: 'work.add', day: CARSAMBA, title: 'Rapor, son hâli', minutes: 15 }, { type: 'work.add', day: CARSAMBA, title: 'Rapor', taskId: id, minutes: 30 }, { type: 'work.log', id, day: '2026-12-22', minutes: 60 });
  const s = sirala(s1, { type: 'work.edit', id: satir(s1, '2026-12-22', 'Rapor').id, title: 'Rapor, son hâli' }), o = ozet(s);
  assert.deepEqual([o.known, o.jobs.length, o.jobs[0]!.minutes, o.jobs[0]!.days], [105, 1, 105, 2]);
});

test('fazla mesai yalnız düzen belirlenince, günün kendi düzenine göre hesaplanır', () => {
  const g = gunler(onGun());
  assert.equal(overtime(g, defaultSettings.norm), null);
  // Cuma 11 sa 30 dk, cumartesi 9 sa. Hafta içi 9 saatlik düzende, normal güne alınmayan cumartesinin tamamı fazladır.
  assert.equal(overtime(g, { minutes: 540, days: '01234', saturday: 300 }), 150 + 540);
  assert.equal(overtime(g, { minutes: 540, days: '012345', saturday: 300 }), 150 + 240, 'cumartesi kendi 5 saatiyle sayılır');
  assert.equal(overtime(g, { minutes: 540, days: '012345', saturday: 540 }), 150);
  assert.equal(overtime(g, { minutes: 480, days: '012345', saturday: 480 }), 210 + 6 * 60, 'kısa düzende her günün fazlası ayrı toplanır');
});

test('5 saat çalışılan cumartesi fazla mesai değildir, 6 saatte 1 saat fazladır, pazarın tamamı fazladır', () => {
  const calis = (day: Day, saat: number) => gunler(sirala(emptyState(), { type: 'work.day', day, kind: 'work', start: 510, end: 510 + saat * 60, rest: 0 }));
  const duzen = { ...defaultSettings.norm, minutes: 540 }, CUMARTESI = '2026-12-19', PAZAR = '2026-12-20';
  assert.deepEqual([4, 5, 6].map((saat) => overtime(calis(CUMARTESI, saat), duzen)), [0, 0, 60]);
  assert.deepEqual([9, 10].map((saat) => overtime(calis('2026-12-18', saat), duzen)), [0, 60], 'hafta içi kendi süresiyle sayılır');
  assert.equal(overtime(calis(PAZAR, 3), duzen), 180);
  assert.equal(overtime(calis(CUMARTESI, 6), defaultSettings.norm), null, 'normal süre yazılmadıysa hesap kapalıdır');
  // Kayıtsız günlerden mesai de fazla mesai de çıkmaz.
  assert.equal(overtime(gunler(emptyState()), duzen), 0);
});

test('ilk kurulumun düzeninde hafta içi 8 sa 45 dakikadan, cumartesi 5 saatten fazlası fazla mesaidir', () => {
  const { norm } = patchSettings(defaultSettings, firstSettings);
  const calis = (day: Day, dk: number) => overtime(gunler(sirala(emptyState(), { type: 'work.day', day, kind: 'work', start: 510, end: 510 + dk, rest: 0 })), norm);
  assert.deepEqual([525, 540].map((dk) => calis('2026-12-18', dk)), [0, 15]);
  assert.deepEqual([300, 360].map((dk) => calis('2026-12-19', dk)), [0, 60]);
  assert.equal(overtime(gunler(emptyState()), norm), 0, 'düzen günlüğe kendiliğinden kayıt düşmez');
  assert.equal(overtime(gunler(onGun()), patchSettings(patchSettings(defaultSettings, firstSettings), { norm: { minutes: 0 } }).norm), null, 'süre silinince hesap kapanır');
});

test('günler haftaya ve aya toplanır, sınırlar takvime uyar', () => {
  const g = gunler(onGun());
  assert.deepEqual(buckets(g, 'week').map((b) => [b.key, b.from, b.to, b.known, b.net]), [
    ['2026-12-14', '2026-12-14', '2026-12-20', 540 + 420 + 540 + 690 + 540, 540 * 4 + 690], ['2026-12-21', '2026-12-21', CARSAMBA, 430 + 480 + 360, 1080],
  ]);
  assert.equal(buckets(g, 'day').length, 10);
  // Pazartesinin 7 sa 10 dakikası toplamda durur ama net mesaiyle karşılaştırılmaz.
  assert.deepEqual(buckets(g, 'week').map((b) => b.loose), [0, 430]);
  assert.deepEqual(buckets(worksBetween(emptyState(), '2026-12-30', '2027-01-02'), 'month').map((b) => [b.key, b.net]), [['2026-12-01', null], ['2027-01-01', null]]);
  const yil = yearGrid(2026);
  assert.deepEqual([yil.length, yil[0], yil.at(-1), yil.flat().filter(Boolean).length], [
    53, [null, null, null, '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'], ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null], 365,
  ]);
});

test('grafiğin çizgileri yuvarlak saatlerdedir ve en uzun sütunu içine alır', () => {
  const saat = (dk: number) => Object.values(axisOf(dk)).map((n) => n / 60);
  assert.deepEqual([0, 45, 480, 690, 1440].map(saat), [[1, 1], [1, 1], [2, 8], [3, 12], [6, 24]]);
  for (let dk = 1; dk < 400_000; dk += 997) {
    const { step, top } = axisOf(dk);
    assert.ok(top >= dk && top / step <= 4 && step % 60 === 0, String(dk));
  }
  assert.deepEqual([0, 1, 179, 180, 359, 360, 539, 540, 900].map(levelOf), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
});

test('normal çalışma düzeni ayarlarda saklanır, bozuk değer eskisini değiştirmez', () => {
  const s = patchSettings(defaultSettings, { norm: { minutes: 540 } });
  assert.deepEqual(s.norm, { minutes: 540, days: '012345', saturday: 300 });
  assert.deepEqual(patchSettings(s, { norm: { minutes: 5000, days: '789', saturday: 0 } }).norm, s.norm);
  assert.deepEqual(patchSettings(s, { norm: { saturday: 360 } }).norm, { minutes: 540, days: '012345', saturday: 360 });
});

test('eski ayarda cumartesinin süresi yoktur: 5 saat önerilir, seçilmiş günler ve süre durur', () => {
  const oku = (norm: object) => readSettings({ format: 2, norm }).norm;
  // Günlerine dokunulmamış düzene cumartesi de katılır.
  assert.deepEqual(oku({ minutes: 540, days: '01234' }), { minutes: 540, days: '012345', saturday: 300 });
  assert.deepEqual(oku({ minutes: 0, days: '01234' }), { minutes: 0, days: '012345', saturday: 300 });
  // Kullanıcının seçtiği günler olduğu gibi kalır.
  for (const days of ['012345', '0123', '0123456', '']) assert.deepEqual(oku({ minutes: 480, days }), { minutes: 480, days, saturday: 300 });
  // Bu sürümde cumartesiyi çıkaranın seçimi, ayar yeniden okununca da durur.
  const secilen = patchSettings(defaultSettings, { norm: { minutes: 540, days: '01234' } });
  assert.deepEqual(readSettings(JSON.parse(JSON.stringify(storedSettings(secilen)))).norm, { minutes: 540, days: '01234', saturday: 300 });
});
