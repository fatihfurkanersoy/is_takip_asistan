import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../../src/core/dates.ts';
import { axisOf, BAR_MIN, barOf, dayOf, fmtSpread, homeOf, numberOf, reachOf, towards, within, type Bar, type Track } from '../../src/core/team-plan.ts';
import type { TeamIssue } from '../../src/core/team.ts';
import { BUGUN } from '../ekip-ornek.ts';

const is = (opened: string | null, due: string | null, iid = 1): TeamIssue => ({ iid, title: 'İş', url: '', labels: [], opened, due, assigned: [], mentioned: [] });
/** Üç hafta, 1050 piksel: gün başına 50 piksel. 14 Aralık solda. */
const UC_HAFTA: Track = { at: homeOf(BUGUN, 21), days: 21, width: 1050 };
const YAZI = { title: 200, status: 140, brief: 90 };
const cubuk = (i: TeamIssue, t = UC_HAFTA, yazi = YAZI, bugun = BUGUN) => {
  const b = barOf(i, bugun, t, yazi);
  assert.ok(b && !('away' in b), 'çubuk görünmeli');
  return b as Bar;
};
const uclar = (b: Bar) => [b.left, b.left + b.width];

test('taze açılış: üç hafta önceki pazartesiden başlar, kısa ölçekler bu haftadan', () => {
  assert.deepEqual([7, 14, 21, 28, 56, 91].map((gun) => dayOf(homeOf(BUGUN, gun))), ['2026-12-21', '2026-12-21', '2026-12-14', '2026-12-14', '2026-12-14', '2026-12-14']);
  assert.equal(fmtSpread('2026-12-14', '2027-01-03'), '14 Ara 2026 – 3 Oca 2027');
  assert.equal(fmtSpread('2026-12-07', '2026-12-27'), '7 Ara – 27 Ara 2026');
  assert.equal(dayOf(numberOf('1999-12-31')), '1999-12-31');
});

test('çubuk açılış gününün ortasından son günün ortasına uzanır', () => {
  assert.deepEqual(uclar(cubuk(is('2026-12-16', '2026-12-25'))), [125, 575]);
  const b = cubuk(is('2026-12-16', '2026-12-25'));
  assert.deepEqual([b.before, b.after, b.late, b.title, b.status], [false, false, null, 'in', 'right']);
});

test('geciken iş bugüne uzar, son tarihi yerinde kalır', () => {
  const b = cubuk(is('2026-12-03', '2026-12-20'));
  assert.deepEqual(uclar(b), [0, 475]);
  assert.deepEqual([b.before, b.after, b.late, b.mark], [true, false, 325, true], '20 Aralık’ın ortası');
  const bugun = cubuk(is('2026-12-11', BUGUN));
  assert.deepEqual([...uclar(bugun), bugun.late], [0, 475, null], 'son gün boyunca gecikme yoktur');
  const eski = cubuk(is('2026-11-01', '2026-11-20'));
  assert.deepEqual([eski.late, eski.mark], [0, false], 'son tarihi solda kalan işin görünen kısmı hep gecikmedir');
});

test('iki ucu taşan çubuk kırpılır, durum yazısı içeride kalır', () => {
  const b = cubuk(is('2026-12-01', '2027-02-01'));
  assert.deepEqual([...uclar(b), b.before, b.after, b.status], [0, 1050, true, true, 'in']);
  const sagda = cubuk(is('2026-12-30', '2027-02-01'), UC_HAFTA, YAZI, '2026-12-31');
  assert.deepEqual([sagda.left, sagda.after, sagda.title, sagda.status], [825, true, 'in', 'left'], 'dar kalan çubukta durum sola geçer');
});

test('kısa çubukta yazılar boş alana taşınır, aynı gün biten iş de tutulur', () => {
  const b = cubuk(is('2026-12-24', '2026-12-24'));
  assert.deepEqual([b.width, b.left + b.width / 2, b.title, b.status], [BAR_MIN, 525, 'right', 'right']);
  const sagda = cubuk(is('2027-01-02', '2027-01-03'), UC_HAFTA, YAZI, '2027-01-02');
  assert.deepEqual([sagda.width, sagda.title, sagda.status], [50, 'left', 'left']);
  const kisaAd = cubuk(is('2026-12-22', '2026-12-24'), UC_HAFTA, { ...YAZI, title: 90 });
  assert.deepEqual([kisaAd.title, kisaAd.status], ['in', 'right'], 'kısa ad kısa çubuğa sığıyorsa yerinde kalır');
  const uzunAd = (acildi: string, son: string) => cubuk(is(acildi, son), UC_HAFTA, { ...YAZI, title: 400 }, '2026-12-14');
  assert.deepEqual([uzunAd('2026-12-14', '2026-12-18'), uzunAd('2026-12-29', '2027-01-02')].map((x) => [x.width, x.title, x.status]), [[200, 'right', 'right'], [200, 'left', 'left']], 'kesilecek ad, yanda tamamına yer varsa oraya geçer');
  assert.equal(uzunAd('2026-12-14', '2026-12-20').title, 'in', 'geniş çubukta üç noktayla içeride kalır');
});

test('dar yerde önce tarih, sonra kalan süre gider, ad kalır', () => {
  // Gün başına 20 piksel: üç hafta 420 piksel.
  const dar: Track = { ...UC_HAFTA, width: 420 }, bak = (b: Bar) => [b.title, b.status, b.told];
  assert.deepEqual(bak(cubuk(is('2026-12-14', '2026-12-25'))), ['in', 'right', 'full']);
  assert.deepEqual(bak(cubuk(is('2026-12-21', '2027-01-01'), dar)), ['in', 'left', 'full'], 'solda yer varsa oraya');
  assert.deepEqual(bak(cubuk(is('2026-12-19', '2026-12-29'), dar)), ['in', 'right', 'brief'], 'tarihsiz hâli sağa sığıyor');
  assert.deepEqual(bak(cubuk(is('2026-12-15', '2027-01-01'), dar)), ['in', 'in', 'full']);
  assert.deepEqual(bak(cubuk(is('2026-12-18', '2026-12-31'), { ...dar, width: 300 })), ['in', 'in', 'none']);
  assert.deepEqual(bak(cubuk(is('2026-12-22', '2026-12-24'), { ...dar, width: 340 })), ['right', 'right', 'none'], 'dışarıda da ada yer kalır');
});

test('kenardaki iş, basınca çubuğu görünecek yere götürür', () => {
  const t = (gun: string): Track => ({ ...UC_HAFTA, at: numberOf(gun) });
  for (const [i, nerede] of [[is('2026-12-16', '2026-12-25'), '2027-02-01'], [is('2026-12-01', '2026-12-10'), '2027-02-01'], [is('2026-12-16', '2026-12-25'), '2026-10-05'], [is(null, '2027-06-01'), '2026-12-14']] as const) {
    const uzak = barOf(i, BUGUN, t(nerede), YAZI);
    assert.ok(uzak && 'away' in uzak);
    const at = towards(i, BUGUN, 21, uzak.away), b = barOf(i, BUGUN, { ...UC_HAFTA, at }, YAZI);
    assert.ok(b && 'left' in b && b.left >= 0 && b.left + b.width <= 1050, `${nerede} → ${dayOf(at)}`);
  }
});

test('görünen aralığın dışındaki işin yönü bilinir', () => {
  const t = (gun: string): Track => ({ ...UC_HAFTA, at: numberOf(gun) });
  assert.deepEqual(barOf(is('2026-12-16', '2026-12-25'), BUGUN, t('2027-01-04'), YAZI), { away: 'left' });
  assert.deepEqual(barOf(is('2026-12-16', '2026-12-25'), BUGUN, t('2026-11-02'), YAZI), { away: 'right' });
  assert.equal(barOf(is('2026-12-16', null), BUGUN, UC_HAFTA, YAZI), null, 'tarihsiz işe çubuk çizilmez');
  assert.equal(barOf(is('2026-12-16', '2026-12-25'), BUGUN, { ...UC_HAFTA, width: 0 }, YAZI), null);
});

test('açılış günü bilinmiyorsa başlangıç uydurulmaz', () => {
  const b = cubuk(is(null, '2026-12-25'));
  assert.deepEqual([b.width, b.left + b.width / 2, b.before, b.late], [BAR_MIN, 575, false, null]);
  assert.deepEqual([...uclar(cubuk(is(null, '2026-12-20'))), cubuk(is(null, '2026-12-20')).late], [325, 475, 0], 'yalnız gecikme çizilir');
  const ters = cubuk(is('2026-12-18', '2026-12-16'));
  assert.deepEqual([...uclar(ters), ters.late, ters.mark], [225, 475, 0, false], 'son tarihinden sonra açılan işin tamamı gecikmedir');
});

test('yatay kaydırma en eski açılışa ve en uzak son tarihe ulaşır', () => {
  const uc = reachOf([is('2024-03-05', '2026-12-28'), is('2026-12-01', '2028-06-10'), is('2020-01-01', null)], BUGUN, 21);
  assert.ok(uc.from < numberOf('2024-03-05') && uc.to > numberOf('2028-06-10'));
  assert.ok(uc.from > numberOf('2020-01-01'), 'çubuğu olmayan iş uçları uzatmaz');
  const bos = reachOf([], BUGUN, 21), ev = homeOf(BUGUN, 21);
  assert.ok(bos.from < ev && bos.to > ev + 21, 'iş yokken de iki yana kaydırılabilir');
  assert.deepEqual([within(-1e6, 21, bos), within(1e6, 21, bos), within(ev, 21, bos)], [bos.from, bos.to - 21, ev]);
});

test('başlık: ay geçişi, hafta sonu ve bugün', () => {
  const a = axisOf(UC_HAFTA, BUGUN), gun = (d: string) => a.cells[numberOf(d) - UC_HAFTA.at]!;
  assert.equal(a.unit, 'day');
  assert.deepEqual([a.cells.length, a.cells[0]!.name, a.cells[0]!.label, a.cells.at(-1)!.label], [21, 'Pzt', '14', '3']);
  assert.equal(gun('2027-01-01').label, '1 Oca');
  assert.equal(gun('2027-01-01').full, '1 Ocak 2027');
  assert.deepEqual([gun('2026-12-19').weekend, gun('2026-12-21').weekend, gun(BUGUN).today], [true, false, true]);
  assert.equal(a.now, 475);
  assert.deepEqual(a.weekends, [{ left: 250, width: 100 }, { left: 600, width: 100 }, { left: 950, width: 100 }]);
  assert.deepEqual([a.weeks, a.lines.length], [[350, 700], 18]);
  assert.equal(axisOf({ ...UC_HAFTA, at: numberOf('2027-01-04') }, BUGUN).now, null);
});

test('başlık: uzun ölçekte haftalar yazar, kesirli konumda uçlar doğru kalır', () => {
  const a = axisOf({ at: homeOf(BUGUN, 91), days: 91, width: 1050 }, BUGUN);
  assert.deepEqual([a.unit, a.cells.length, a.lines.length], ['week', 13, 0]);
  assert.deepEqual(a.cells.slice(0, 4).map((c) => [c.name, c.label]), [['Ara 2026', '14–20'], ['', '21–27'], ['Oca 2027', '28–3'], ['', '4–10']]);
  assert.deepEqual(axisOf({ at: homeOf(BUGUN, 56), days: 56, width: 1050 }, BUGUN).cells[0]!.name, 'Aralık 2026');
  const kesir = axisOf({ at: homeOf(BUGUN, 21) + 5.5, days: 21, width: 1050 }, BUGUN);
  assert.deepEqual([kesir.cells.length, kesir.cells[0]!.left, kesir.weekends[0]], [22, -25, { left: -25, width: 100 }]);
  const pazar = axisOf({ at: numberOf('2026-12-20'), days: 21, width: 1050 }, BUGUN);
  assert.deepEqual(pazar.weekends[0], { left: 0, width: 50 });
});

test('gece yarısında çubuklar yeni güne göre değişir', () => {
  const i = is('2026-12-16', BUGUN), yarin = addDays(BUGUN, 1);
  assert.equal(cubuk(i).late, null);
  const b = cubuk(i, UC_HAFTA, YAZI, yarin);
  assert.deepEqual([...uclar(b), b.late], [125, 525, 350]);
  assert.equal(homeOf('2026-12-27', 21) + 7, homeOf('2026-12-28', 21), 'yeni haftada çizelge de ilerler');
});
