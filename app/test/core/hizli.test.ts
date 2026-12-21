import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuick, type Quick } from '../../src/core/quick.ts';
import { gun, ornek, projeId, PZT } from './yardim.ts';

// Bugün 21 Aralık 2026 Pazartesi.
const s = ornek();
const oku = (metin: string): Partial<Quick> => {
  const { marks: _, ...q } = parseQuick(metin, { today: PZT, projects: Object.values(s.projects) });
  return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== null));
};
const batarya = projeId(s, 'Batarya'), motor = projeId(s, 'Motor ECU');

test('düz cümle yazıldığı gibi görev olur', () => {
  assert.deepEqual(oku('rapor taslağını yaz'), { title: 'rapor taslağını yaz' });
  assert.deepEqual(oku('  '), { title: '' });
});

test('saat yazınca toplantı anlaşılır', () => {
  assert.deepEqual(oku('yarın 14:00 Batarya toplantısı 45 dk'), {
    title: 'Batarya toplantısı', kind: 'meeting', day: gun(1), start: 840, duration: 45, projectId: batarya,
  });
  assert.deepEqual(oku('saat 9.30’da kalite görüşmesi'), { title: 'Kalite görüşmesi', kind: 'meeting', start: 570 });
  assert.deepEqual(oku('perşembe 10:00-11:30 sürüm planı'), { title: 'Sürüm planı', kind: 'meeting', day: gun(3), start: 600, duration: 90 });
  assert.deepEqual(oku('bugün saat 16 da durum toplantısı 1 saat'), { title: 'Durum toplantısı', kind: 'meeting', day: PZT, start: 960, duration: 60 });
});

test('süre türleri okunur', () => {
  for (const [yazi, dk] of [['1,5 saat', 90], ['yarım saat', 30], ['bir saat', 60], ['2 saat', 120], ['90 dakika', 90]] as const) {
    assert.equal(oku(`15:00 toplantı ${yazi}`).duration, dk, yazi);
  }
});

test('toplantı değilse süre başlıkta kalır', () => {
  assert.deepEqual(oku('30 dk yük testi yap'), { title: '30 dk yük testi yap' });
});

test('sürüm ve ölçü sayıları saat sanılmaz', () => {
  for (const t of ['v14.20 sürümünü çıkar', '3.30 V hattını ölç', '12.25 mm kabloyu sipariş et', 'IP 10.20.30.40 ayarla']) {
    assert.deepEqual(oku(t), { title: t }, t);
  }
});

test('gün adı ve tarih plan gününü verir', () => {
  assert.deepEqual(oku('çarşamba anteni dene'), { title: 'Anteni dene', day: gun(2) });
  assert.deepEqual(oku('cuma günü şemayı gönder'), { title: 'Şemayı gönder', day: gun(4) });
  assert.deepEqual(oku('24 Aralık kabloları say'), { title: 'Kabloları say', day: gun(3) });
  assert.deepEqual(oku('5 Ocak bütçe dosyası'), { title: 'Bütçe dosyası', day: '2027-01-05' });
  assert.deepEqual(oku('24.12.2026 kabloları say'), { title: 'Kabloları say', day: gun(3) });
  assert.deepEqual(oku('öbür gün kargo'), { title: 'Kargo', day: gun(2) });
});

test('aynı günün adı bugünü, haftaya aynı gün sonraki haftayı gösterir', () => {
  assert.equal(oku('pazartesi rapor').day, PZT);
  assert.equal(oku('haftaya pazartesi rapor').day, gun(7));
  assert.equal(oku('haftaya salı rapor').day, gun(8));
  assert.equal(oku('gelecek hafta çarşamba rapor').day, gun(9));
});

test('yalnız haftaya denirse gün verilmez, gelecek haftaya bırakılır', () => {
  assert.deepEqual(oku('haftaya kalibrasyon belgesini iste'), { title: 'Kalibrasyon belgesini iste', week: gun(7) });
  assert.deepEqual(oku('gelecek hafta stok say'), { title: 'Stok say', week: gun(7) });
});

test('kadar ve son gün teslim tarihini verir, plan gününü vermez', () => {
  assert.deepEqual(oku('cumaya kadar raporu bitir'), { title: 'Raporu bitir', due: gun(4) });
  assert.deepEqual(oku('raporu 24 Aralık’a kadar bitir'), { title: 'Raporu bitir', due: gun(3) });
  assert.deepEqual(oku('yarına kadar teklif'), { title: 'Teklif', due: gun(1) });
  assert.deepEqual(oku('teklifi hazırla son gün perşembe'), { title: 'Teklifi hazırla', due: gun(3) });
});

test('proje # ile ya da adı geçince bulunur', () => {
  assert.deepEqual(oku('#motor hata sayaçlarını sıfırla'), { title: 'Hata sayaçlarını sıfırla', projectId: motor });
  assert.deepEqual(oku('Batarya: hücreleri eşle'), { title: 'Hücreleri eşle', projectId: batarya });
  assert.deepEqual(oku('Batarya — hücreleri eşle'), { title: 'Hücreleri eşle', projectId: batarya });
  assert.deepEqual(oku('batarya hücrelerini eşle'), { title: 'batarya hücrelerini eşle', projectId: batarya });
  assert.deepEqual(oku('#yok deneme'), { title: '#yok deneme' });
});

test('pazar kelimesi tek başına gün sayılmaz', () => {
  assert.deepEqual(oku('pazar araştırmasını oku'), { title: 'pazar araştırmasını oku' });
  assert.deepEqual(oku('pazar günü yedek al'), { title: 'Yedek al', day: gun(6) });
});

test('günlük dilde söylenen saatler okunur', () => {
  assert.equal(oku('saat 3’te kalite toplantısı').start, 15 * 60);
  assert.equal(oku('saat 9 buçukta kalite toplantısı').start, 9 * 60 + 30);
  assert.equal(oku('toplantı 14’te').start, 14 * 60);
  assert.equal(oku('1 saat 15 dk test sür').start, undefined);
});

test('beklenen yanıt anlaşılır', () => {
  assert.deepEqual(oku('Ahmet’ten ölçüm dosyası bekliyorum'), { title: 'Ahmet’ten ölçüm dosyası', kind: 'wait' });
  assert.deepEqual(oku('bekle: tedarikçi fiyatı'), { title: 'Tedarikçi fiyatı', kind: 'wait' });
});

test('yalnız zaman yazılırsa başlık boş kalmaz', () => {
  assert.equal(oku('yarın 14:00 toplantı').title, 'Toplantı');
  assert.equal(oku('yarın 14:00').title, '');
});

test('tanınan parçaların yeri bildirilir', () => {
  const metin = 'yarın 14:00 Batarya toplantısı';
  const { marks } = parseQuick(metin, { today: PZT, projects: Object.values(s.projects) });
  assert.deepEqual(marks.map((m) => metin.slice(m.from, m.to)), ['yarın', '14:00']);
});

test('tırnak içindeki cümle olduğu gibi başlık olur', () => {
  assert.deepEqual(oku('"yarın 14:00 ne olacak?"'), { title: 'yarın 14:00 ne olacak?' });
  assert.deepEqual(oku('“Batarya: ilk sürüm”'), { title: 'Batarya: ilk sürüm' });
});
