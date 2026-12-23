import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../../src/core/dates.ts';
import {
  axisOf, BAR_MIN, barOf, dayOf, fmtSpread, homeOf, numberOf, pinned, reachOf, scaleName, towards, within, type Bar, type BarText, type Track,
} from '../../src/core/team-plan.ts';
import type { TeamIssue } from '../../src/core/team.ts';
import { BUGUN } from '../ekip-ornek.ts';

const is = (opened: string | null, due: string | null, iid = 1): TeamIssue => ({ iid, title: 'İş', url: '', labels: [], opened, due, assigned: [], mentioned: [] });
/** Üç hafta, 1050 piksel: gün başına 50 piksel. 14 Aralık solda. */
const UC_HAFTA: Track = { at: homeOf(BUGUN, 21), days: 21, width: 1050 };
const YAZI: BarText = { edge: 15, badge: 40, name: 160, tag: 60, status: 140, brief: 90 };
const cubuk = (i: TeamIssue, t = UC_HAFTA, yazi = YAZI, bugun = BUGUN) => {
  const b = barOf(i, bugun, t, yazi);
  assert.ok(b && !('away' in b), 'çubuk görünmeli');
  return b as Bar;
};
const uclar = (b: Bar) => [b.left, b.left + b.width];
const icinde = (b: Bar) => [b.badge, b.name];
const yaninda = (b: Bar) => [b.status, b.told, b.tag];

test('taze açılış: üç hafta önceki pazartesiden başlar, kısa ölçekler bu haftadan', () => {
  assert.deepEqual([7, 14, 21, 28, 56, 91].map((gun) => dayOf(homeOf(BUGUN, gun))), ['2026-12-21', '2026-12-21', '2026-12-14', '2026-12-14', '2026-12-14', '2026-12-14']);
  assert.equal(fmtSpread('2026-12-14', '2027-01-03'), '14 Ara 2026 – 3 Oca 2027');
  assert.equal(fmtSpread('2026-12-07', '2026-12-27'), '7 Ara – 27 Ara 2026');
  assert.equal(dayOf(numberOf('1999-12-31')), '1999-12-31');
});

test('çubuk açılış gününün başından son günün sonuna uzanır', () => {
  const b = cubuk(is('2026-12-16', '2026-12-25'));
  assert.deepEqual(uclar(b), [100, 600]);
  assert.deepEqual([b.before, b.after, b.late, ...icinde(b), ...yaninda(b)], [false, false, null, true, 'full', 'right', 'full', false]);
});

test('geciken iş bugünün sonuna uzar, son tarihi yerinde kalır', () => {
  const b = cubuk(is('2026-12-03', '2026-12-20'));
  assert.deepEqual(uclar(b), [0, 500]);
  assert.deepEqual([b.before, b.after, b.late, b.mark], [true, false, 350, true], 'gecikme 21 Aralık’ta başlar');
  const bugun = cubuk(is('2026-12-11', BUGUN));
  assert.deepEqual([...uclar(bugun), bugun.late], [0, 500, null], 'son gün boyunca gecikme yoktur');
  const eski = cubuk(is('2026-11-01', '2026-11-20'));
  assert.deepEqual([eski.late, eski.mark], [0, false], 'son tarihi solda kalan işin görünen kısmı hep gecikmedir');
});

test('iki ucu taşan çubuk kırpılır, kalan süre içeride yazar', () => {
  const b = cubuk(is('2026-12-01', '2027-02-01'));
  assert.deepEqual([...uclar(b), b.before, b.after, ...yaninda(b)], [0, 1050, true, true, 'in', 'full', false]);
  const sagda = cubuk(is('2026-12-30', '2027-02-01'), UC_HAFTA, YAZI, '2026-12-31');
  assert.deepEqual([sagda.left, sagda.after, ...icinde(sagda), ...yaninda(sagda)], [800, true, true, 'full', 'left', 'full', false], 'adı kestirecekse sola geçer');
});

/** Tek günlük çubuk, istenen genişlikte. Sağında yedi gün boştur. */
const en = (width: number, yazi = YAZI) => cubuk(is('2026-12-16', '2026-12-16'), { ...UC_HAFTA, days: 10, width: width * 10 }, yazi, '2026-12-14');

test('ad çubuğun dışına yazılmaz: önce numara gider, sonra ad kesilir, sonra görünmez', () => {
  // Kenarlar 15, numara 40, ad 160 piksel.
  assert.deepEqual([215, 214, 175, 174, 119, 118, 47, 46].map((w) => icinde(en(w))), [
    [true, 'full'], [false, 'full'], [false, 'full'], [true, 'cut'], [true, 'cut'], [false, 'cut'], [false, 'cut'], [false, 'none'],
  ]);
  assert.deepEqual(icinde(en(46, { ...YAZI, badge: 31 })), [true, 'none'], 'ada yer yoksa numara sığabilir');
});

test('adı sığmayan işin yanında S3 etiketi yazar, sığanda ve etiketi olmayanda yazmaz', () => {
  assert.deepEqual([175, 174, 46].map((w) => en(w).tag), [false, true, true]);
  assert.deepEqual(yaninda(en(46, { ...YAZI, tag: 0 })), ['right', 'full', false]);
  // Sağa sığmayan etiket kalan süreyle birlikte sola geçer, hiçbir yana sığmıyorsa yalnız kalan süre içeridedir.
  const uzun = { ...YAZI, name: 2000 }, sonda = cubuk(is('2026-12-28', '2027-01-03'), UC_HAFTA, uzun), boydan = cubuk(is('2026-12-14', '2027-01-03'), UC_HAFTA, uzun);
  assert.deepEqual([...icinde(sonda), ...yaninda(sonda)], [true, 'cut', 'left', 'full', true]);
  assert.deepEqual([...icinde(boydan), ...yaninda(boydan)], [true, 'cut', 'in', 'full', false]);
  // Etiket, tarihten önce gelir: ikisi birden sığmazsa tarih gider.
  const dar = cubuk(is('2026-12-14', '2026-12-30'), UC_HAFTA, uzun);
  assert.deepEqual([1050 - dar.width - 7, ...yaninda(dar)], [193, 'right', 'brief', true]);
});

test('dar yerde önce tarih, sonra kalan süre gider, ad kalır', () => {
  // Gün başına 20 piksel: üç hafta 420 piksel.
  const dar: Track = { ...UC_HAFTA, width: 420 }, bak = (acildi: string, son: string, t = dar) => { const b = cubuk(is(acildi, son), t); return [b.name, b.status, b.told]; };
  assert.deepEqual(bak('2026-12-14', '2026-12-25', UC_HAFTA), ['full', 'right', 'full']);
  assert.deepEqual(bak('2026-12-22', '2027-01-01'), ['full', 'left', 'full'], 'solda yer varsa oraya');
  assert.deepEqual(bak('2026-12-19', '2026-12-29'), ['full', 'right', 'brief'], 'tarihsiz hâli sağa sığıyor');
  assert.deepEqual(bak('2026-12-15', '2027-01-01'), ['full', 'in', 'full']);
  assert.deepEqual(bak('2026-12-18', '2026-12-31', { ...dar, width: 300 }), ['full', 'right', 'none'], 'adı kestirmek yerine süre gider');
});

test('kısa iş de tutulur', () => {
  // Gün başına 5 piksel.
  const uzak: Track = { ...UC_HAFTA, days: 91, width: 455 }, b = cubuk(is('2026-12-24', '2026-12-24'), uzak);
  assert.deepEqual([b.width, b.left + b.width / 2, ...icinde(b), ...yaninda(b)], [BAR_MIN, 52.5, false, 'none', 'right', 'full', true]);
  const ilk = cubuk(is('2026-12-14', '2026-12-14'), uzak, YAZI, '2026-12-14'), son = cubuk(is('2027-03-14', '2027-03-14'), uzak);
  assert.deepEqual([uclar(ilk), uclar(son)], [[0, BAR_MIN], [455 - BAR_MIN, 455]], 'kenarda dışarı taşmaz');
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
  const t = (gun: string): Track => ({ ...UC_HAFTA, at: numberOf(gun) }), i = is('2026-12-16', '2026-12-25');
  assert.deepEqual(barOf(i, BUGUN, t('2027-01-04'), YAZI), { away: 'left' });
  assert.deepEqual(barOf(i, BUGUN, t('2026-11-02'), YAZI), { away: 'right' });
  // Çubuk bütün günleri kapladığı için sınır gün başıdır.
  assert.deepEqual([barOf(i, BUGUN, t('2026-12-26'), YAZI), barOf(i, BUGUN, t('2026-11-25'), YAZI)], [{ away: 'left' }, { away: 'right' }]);
  assert.deepEqual([uclar(cubuk(i, t('2026-12-25'))), uclar(cubuk(i, t('2026-11-26')))], [[0, 50], [1000, 1050]]);
  assert.equal(barOf(is('2026-12-16', null), BUGUN, UC_HAFTA, YAZI), null, 'tarihsiz işe çubuk çizilmez');
  assert.equal(barOf(i, BUGUN, { ...UC_HAFTA, width: 0 }, YAZI), null);
});

test('açılış günü bilinmiyorsa başlangıç uydurulmaz', () => {
  const b = cubuk(is(null, '2026-12-25'));
  assert.deepEqual([...uclar(b), b.before, b.late], [550, 600, false, null], 'yalnız son gün');
  const gec = cubuk(is(null, '2026-12-20'));
  assert.deepEqual([...uclar(gec), gec.late, gec.mark], [300, 500, 50, true], 'son gün ve gecikme çizilir');
  const ters = cubuk(is('2026-12-18', '2026-12-16'));
  assert.deepEqual([...uclar(ters), ters.late, ters.mark], [200, 500, 0, false], 'son tarihinden sonra açılan işin tamamı gecikmedir');
});

test('yatay kaydırma en eski açılışa ve en uzak son tarihe ulaşır', () => {
  const uc = reachOf([is('2024-03-05', '2026-12-28'), is('2026-12-01', '2028-06-10'), is('2020-01-01', null)], BUGUN, 21);
  assert.ok(uc.from < numberOf('2024-03-05') && uc.to > numberOf('2028-06-10'));
  assert.ok(uc.from > numberOf('2020-01-01'), 'çubuğu olmayan iş uçları uzatmaz');
  const bos = reachOf([], BUGUN, 21), ev = homeOf(BUGUN, 21);
  assert.ok(bos.from < ev && bos.to > ev + 21, 'iş yokken de iki yana kaydırılabilir');
  assert.deepEqual([within(-1e6, 21, bos), within(1e6, 21, bos), within(ev, 21, bos)], [bos.from, bos.to - 21, ev]);
});

test('yakınlaştırınca imlecin altındaki gün yerinde kalır, ara ölçeğin de adı vardır', () => {
  const altinda = (at: number, days: number, part: number) => at + days * part;
  for (const part of [0, 0.4, 1]) for (const next of [7, 20, 90]) assert.ok(Math.abs(altinda(pinned(100, 21, next, part), next, part) - altinda(100, 21, part)) < 1e-9);
  assert.deepEqual([21, 91, 35, 17, 182].map(scaleName), ['3 hafta', '3 ay', '5 hafta', '17 gün', '26 hafta']);
});

test('başlık: ay geçişi, hafta sonu ve bugün', () => {
  const a = axisOf(UC_HAFTA, BUGUN), gun = (d: string) => a.cells[numberOf(d) - UC_HAFTA.at]!;
  assert.deepEqual([a.unit, a.tight], ['day', false]);
  assert.deepEqual([a.cells.length, a.cells[0]!.name, a.cells[0]!.label, a.cells.at(-1)!.label], [21, 'Pzt', '14', '3']);
  assert.deepEqual([gun('2027-01-01').name, gun('2027-01-01').label, gun('2027-01-01').full], ['Cum', '1 Oca', '1 Ocak 2027']);
  assert.deepEqual([gun('2026-12-19').weekend, gun('2026-12-21').weekend, gun(BUGUN).today], [true, false, true]);
  assert.equal(a.now, 475);
  assert.deepEqual(a.weekends, [{ left: 250, width: 100 }, { left: 600, width: 100 }, { left: 950, width: 100 }]);
  assert.deepEqual([a.weeks, a.lines.length], [[350, 700], 18]);
  assert.equal(axisOf({ ...UC_HAFTA, at: numberOf('2027-01-04') }, BUGUN).now, null);
});

test('başlık: ölçek uzayınca günler, haftalar ve aylar sığdığı kadar yazar', () => {
  const bak = (days: number, width = 1050) => axisOf({ at: homeOf(BUGUN, days), days, width }, BUGUN), adlar = (a: ReturnType<typeof bak>) => a.cells.map((c) => c.label);
  // Dört hafta da gün gün bölünür. Dar günde “1 Oca” yerine ayın adı üstte yazar.
  const dort = bak(28), bir = dort.cells[numberOf('2027-01-01') - homeOf(BUGUN, 28)]!;
  assert.deepEqual([dort.unit, dort.tight, dort.cells.length, bir.name, bir.label, bir.full], ['day', true, 28, 'Oca', '1', '1 Ocak 2027']);
  assert.deepEqual([bak(28, 700).unit, bak(28, 699).unit, bak(56, 1400).unit], ['day', 'week', 'day'], 'geçiş, gün sayısına göre değil sığmasına göre');
  // Haftalar ilk gününü yazar, gün çizgileri seçildikçe kalır.
  const sekiz = bak(56), uc = bak(91);
  assert.deepEqual([sekiz.unit, sekiz.tight, adlar(sekiz).slice(0, 4), sekiz.cells[0]!.name, sekiz.cells[0]!.full], ['week', false, ['14 Ara', '21 Ara', '28 Ara', '4 Oca'], '', '14 Aralık 2026 – 20 Aralık 2026']);
  assert.deepEqual([sekiz.lines.length, sekiz.weeks.length, uc.unit, uc.cells.length, uc.lines.length], [48, 7, 'week', 13, 0]);
  assert.deepEqual(sekiz.cells.map((c) => c.today).indexOf(true), 1);
  const yarim = bak(182);
  assert.deepEqual([yarim.unit, adlar(yarim)], ['month', ['Aralık 2026', 'Ocak 2027', 'Şubat 2027', 'Mart 2027', 'Nisan 2027', 'Mayıs 2027', 'Haz 2027']]);
  assert.deepEqual([yarim.weeks.length, yarim.weekends.length, yarim.cells[1]!.full], [6, 0, '1 Ocak 2027 – 31 Ocak 2027']);
});

test('başlık: kesirli konumda uçlar doğru kalır, yarım haftanın adı sığmıyorsa yazılmaz', () => {
  const kesir = axisOf({ at: homeOf(BUGUN, 21) + 5.5, days: 21, width: 1050 }, BUGUN);
  assert.deepEqual([kesir.cells.length, kesir.cells[0]!.left, kesir.weekends[0]], [22, -25, { left: -25, width: 100 }]);
  const pazar = axisOf({ at: numberOf('2026-12-20'), days: 21, width: 1050 }, BUGUN);
  assert.deepEqual(pazar.weekends[0], { left: 0, width: 50 });
  const hafta = (at: string) => { const [ilk, ikinci] = axisOf({ at: numberOf(at), days: 91, width: 1050 }, BUGUN).cells; return [ilk!.left, ilk!.label, ikinci!.label]; };
  assert.deepEqual([hafta('2026-12-16'), hafta('2026-12-18')], [[0, '14 Ara', '21 Ara'], [0, '', '21 Ara']]);
});

test('gece yarısında çubuklar yeni güne göre değişir', () => {
  const i = is('2026-12-16', BUGUN), yarin = addDays(BUGUN, 1);
  assert.equal(cubuk(i).late, null);
  const b = cubuk(i, UC_HAFTA, YAZI, yarin);
  assert.deepEqual([...uclar(b), b.late], [100, 550, 400]);
  assert.equal(homeOf('2026-12-27', 21) + 7, homeOf('2026-12-28', 21), 'yeni haftada çizelge de ilerler');
});
