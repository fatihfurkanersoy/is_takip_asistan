import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, ago, briefly, clock, dayAt, dayName, diffDays, fmtDay, fmtFar, fmtNear, fmtRange, fmtShort, fmtSpan, instant, isDay,
  minutesAt, monthDays, parseClock, waitingSince, weekday, weekName, weekOf,
} from '../../src/core/dates.ts';

const an = (gun: string, saat: string) => instant(gun, parseClock(saat)!);

test('hafta pazartesi başlar', () => {
  assert.equal(weekOf('2026-12-21'), '2026-12-21');
  assert.equal(weekOf('2026-12-27'), '2026-12-21');
  assert.equal(weekOf('2026-12-28'), '2026-12-28');
  assert.equal(weekday('2026-12-21'), 0);
  assert.equal(weekday('2026-12-27'), 6);
});

test('gün hesabı ay, yıl ve artık yıl sınırlarını geçer', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(diffDays('2026-12-21', '2027-01-01'), 11);
  assert.equal(diffDays('2027-01-01', '2026-12-21'), -11);
});

test('ayın ilk ve son günü, sonraki ay için de yıl değişirken de doğrudur', () => {
  assert.deepEqual(monthDays('2026-12-24'), ['2026-12-01', '2026-12-31']);
  assert.deepEqual(monthDays('2026-12-24', 1), ['2027-01-01', '2027-01-31']);
  assert.deepEqual(monthDays('2026-11-30', 1), ['2026-12-01', '2026-12-31']);
  // Ayın son gününden sonraki aya geçerken kısa ay atlanmaz.
  assert.deepEqual(monthDays('2027-01-31', 1), ['2027-02-01', '2027-02-28']);
  assert.deepEqual(monthDays('2028-01-31', 1), ['2028-02-01', '2028-02-29']);
});

test('yalnız gerçek takvim günleri geçerlidir', () => {
  assert.ok(isDay('2026-12-21'));
  for (const kotu of ['2026-02-30', '2026-13-01', '21.12.2026', '', null, 5]) assert.equal(isDay(kotu), false);
});

test('saat ve gün, yerel saate göre çevrilir', () => {
  const ms = an('2026-12-21', '09:50');
  assert.equal(dayAt(ms), '2026-12-21');
  assert.equal(minutesAt(ms), 590);
  assert.equal(new Date(ms).getHours(), 9);
  assert.equal(clock(590), '09:50');
  assert.equal(clock(0), '00:00');
});

test('saat metni okunur, bozuk saat reddedilir', () => {
  assert.equal(parseClock('09:05'), 545);
  assert.equal(parseClock('24:00'), null);
  assert.equal(parseClock('9.5'), null);
});

test('tarihler tasarımdaki gibi yazılır', () => {
  assert.equal(fmtDay('2026-12-24'), '24 Aralık');
  assert.equal(fmtShort('2026-12-24'), '24 Ara');
  assert.equal(dayName('2026-12-23'), 'Çarşamba');
  assert.equal(fmtRange('2026-12-23'), '21 – 27 Aralık');
  assert.equal(fmtRange('2026-12-30'), '28 Aralık – 3 Ocak');
});

test('hafta adı bugüne göre değişir', () => {
  const bugun = '2026-12-23';
  assert.equal(weekName('2026-12-27', bugun), 'Bu hafta');
  assert.equal(weekName('2026-12-28', bugun), 'Gelecek hafta');
  assert.equal(weekName('2026-12-20', bugun), 'Geçen hafta');
  assert.equal(weekName('2027-01-11', bugun), 'Hafta planı');
});

test('son durum zamanı tasarımdaki dille okunur', () => {
  const simdi = an('2026-12-21', '09:50');
  assert.equal(ago(simdi - 60_000, simdi), 'Az önce');
  assert.equal(ago(an('2026-12-21', '09:12'), simdi), 'Bugün, 09.12');
  assert.equal(ago(an('2026-12-20', '16:40'), simdi), 'Dün, 16.40');
  assert.equal(ago(an('2026-12-18', '23:00'), simdi), '3 gün önce');
  assert.equal(ago(an('2026-12-09', '08:00'), simdi), '12 gün önce');
  assert.equal(ago(an('2026-10-05', '08:00'), simdi), '5 Ekim');
  assert.equal(ago(an('2025-02-20', '08:00'), simdi), '20 Şubat 2025');
});

test('yıl yalnız karışabilecek kadar uzak günde yazılır', () => {
  const bugun = '2026-12-21';
  assert.deepEqual(['2027-01-05', '2026-03-01', '2026-02-01', '2027-11-30'].map((g) => fmtFar(g, bugun)), ['5 Ocak', '1 Mart', '1 Şubat 2026', '30 Kasım 2027']);
});

test('dar yerde gün kısa, son güncelleme saat, dün ya da gün olarak yazar', () => {
  const bugun = '2026-12-21', simdi = an(bugun, '09:50');
  assert.deepEqual(['2026-12-26', '2027-01-05', '2026-02-01'].map((g) => fmtNear(g, bugun)), ['26 Ara', '5 Oca', '1 Şub 2026']);
  assert.deepEqual([['2026-12-21', '09:32'], ['2026-12-20', '23:59'], ['2026-12-19', '08:00'], ['2025-12-19', '08:00']].map(([g, s]) => briefly(an(g!, s!), simdi)), ['09:32', 'Dün', '19 Ara', '19 Ara 2025']);
});

test('bekleme süresi gün üzerinden sayılır', () => {
  const simdi = an('2026-12-21', '09:50');
  assert.equal(waitingSince(an('2026-12-21', '08:00'), simdi), 'Bugünden beri');
  assert.equal(waitingSince(an('2026-12-20', '23:59'), simdi), 'Dünden beri');
  assert.equal(waitingSince(an('2026-12-18', '12:00'), simdi), '3 gündür');
});

test('süre okunur yazılır', () => {
  assert.deepEqual([30, 60, 75, 120].map(fmtSpan), ['30 dk', '1 saat', '1 saat 15 dk', '2 saat']);
});
