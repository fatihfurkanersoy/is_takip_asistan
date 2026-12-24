import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuick, type Quick } from '../../src/core/quick.ts';
import { gun, ornek, projeId, PZT } from './yardim.ts';

// Bugün 21 Aralık 2026 Pazartesi.
const s = ornek();
const oku = (metin: string, ek: { places?: string[]; meeting?: boolean } = {}): Partial<Quick> => {
  const { marks: _, ...q } = parseQuick(metin, { today: PZT, projects: Object.values(s.projects), ...ek });
  return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== null));
};
const batarya = projeId(s, 'Batarya'), motor = projeId(s, 'Motor ECU');

test('düz cümle yazıldığı gibi görev olur', () => {
  assert.deepEqual(oku('rapor taslağını yaz'), { title: 'rapor taslağını yaz' });
  assert.deepEqual(oku('  '), { title: '' });
});

test('projeye eşlenen GitLab adı da projeyi söyler, genel sözcük söylemez', () => {
  const projects = [{ id: 'm', name: 'Motor', labels: [] }, { id: 'e', name: 'ECU yazılımı', labels: ['Motor Kontrol', 'S3::Yakıt_Pompası', 'Test'] }];
  const bak = (metin: string) => { const q = parseQuick(metin, { today: PZT, projects }); return [q.projectId, q.title]; };
  assert.deepEqual(bak('motor kontrol kartını dene'), ['e', 'motor kontrol kartını dene'], 'uzun ad önce gelir');
  assert.deepEqual(bak('motor yatağını sök'), ['m', 'motor yatağını sök']);
  assert.deepEqual(bak('Yakıt pompası: debiyi ölç'), ['e', 'Debiyi ölç']);
  assert.deepEqual([bak('#yakıt_pompası debiyi ölç'), bak('#yakıt debiyi ölç')], [['e', 'Debiyi ölç'], [null, '#yakıt debiyi ölç']]);
  assert.deepEqual(bak('test raporunu yaz'), [null, 'test raporunu yaz']);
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

test('tanınan her parçanın yeri ve türü bildirilir: tarih, saat, konum ve proje ayrı renklenir', () => {
  const isaretler = (metin: string) =>
    parseQuick(metin, { today: PZT, projects: Object.values(s.projects) }).marks.map((m) => [metin.slice(m.from, m.to), m.kind]);
  assert.deepEqual(isaretler('yarın 14:00 Batarya toplantısı 45 dk @Toplantı odası'),
    [['yarın', 'day'], ['14:00', 'time'], ['Batarya', 'project'], ['45 dk', 'time'], ['@Toplantı odası', 'place']]);
  assert.deepEqual(isaretler('#motor raporu cumaya kadar bitir'), [['#motor', 'project'], ['cumaya kadar', 'day']]);
  assert.deepEqual(isaretler('bekle: fiyat'), [['bekle:', 'wait']]);
});

test('başlıkta geçen proje adı renklenir ama başlıktan çıkmaz', () => {
  assert.equal(oku('yarın 14:00 Batarya toplantısı').title, 'Batarya toplantısı');
});

test('konum @ ile ya da “yer:”, “konum:” diye yazılır', () => {
  const beklenen = { title: 'Batarya toplantısı', kind: 'meeting', day: gun(1), start: 840, projectId: batarya };
  assert.deepEqual(oku('yarın 14:00 Batarya toplantısı @Toplantı odası 2'), { ...beklenen, place: 'Toplantı odası 2' });
  assert.deepEqual(oku('Batarya toplantısı @toplantı odası yarın 14:00'), { ...beklenen, place: 'Toplantı odası' });
  assert.deepEqual(oku('Batarya toplantısı yarın 14:00 yer: 2. kat'), { ...beklenen, place: '2. kat' });
  assert.deepEqual(oku('konum: Zoom, Batarya toplantısı yarın 14:00'), { ...beklenen, place: 'Zoom' });
  assert.deepEqual(oku('yarın 14:00 @"B blok 3. kat" Batarya toplantısı'), { ...beklenen, place: 'B blok 3. kat' });
});

test('@ başlığın önünde kalırsa yalnız ilk kelime konumdur, başlık boş kalmaz', () => {
  assert.deepEqual(oku('yarın 14:00 @Zoom haftalık durum'), { title: 'Haftalık durum', kind: 'meeting', day: gun(1), start: 840, place: 'Zoom' });
  assert.deepEqual(oku('14:00 @Zoom'), { title: '', kind: 'meeting', start: 840, place: 'Zoom' });
});

test('günlük dilde söylenen konum anlaşılır', () => {
  for (const [yazi, yer] of [
    ['toplantı odasında', 'Toplantı odası'], ['2. kat toplantı odasında', '2. kat toplantı odası'], ['3. katta', '3. kat'], ['B blokta', 'B blok'],
    ['Atatürk salonunda', 'Atatürk salonu'], ['hangarda', 'Hangar'], ['Zoom’da', 'Zoom'], ["Teams'te", 'Teams'], ['Teams üzerinden', 'Teams'],
  ] as const) {
    assert.deepEqual(oku(`yarın 14:00 sürüm planı ${yazi}`), { title: 'Sürüm planı', kind: 'meeting', day: gun(1), start: 840, place: yer }, yazi);
  }
});

test('daha önce yazılmış konum @ olmadan da tanınır', () => {
  const places = ['Kırmızı oda', 'Kırmızı oda 2'];
  assert.deepEqual(oku('14:00 sürüm planı kırmızı oda 2’de', { places }), { title: 'Sürüm planı', kind: 'meeting', start: 840, place: 'Kırmızı oda 2' });
  assert.deepEqual(oku('14:00 kırmızı odada sürüm planı', { places }), { title: 'Sürüm planı', kind: 'meeting', start: 840, place: 'Kırmızı oda' });
});

test('konum yalnız toplantıda aranır, görevin cümlesi olduğu gibi kalır', () => {
  assert.deepEqual(oku('toplantı odasında projeksiyonu değiştir'), { title: 'toplantı odasında projeksiyonu değiştir' });
  assert.deepEqual(oku('@ahmet için not hazırla'), { title: '@ahmet için not hazırla' });
  assert.deepEqual(oku('sürüm planı @Zoom', { meeting: true }), { title: 'Sürüm planı', place: 'Zoom' }, 'Toplantı elle seçildi, saat formda duruyor');
  assert.deepEqual(oku('14:00 @Zoom sürüm planı', { meeting: false }).place, undefined, 'Görev elle seçildi');
});

test('toplantıda “24.12” ve iki haneli yıl tarih sayılır, görevde ölçü olarak kalır', () => {
  assert.deepEqual(oku('24.12 14:00 sürüm planı'), { title: 'Sürüm planı', kind: 'meeting', day: gun(3), start: 840 });
  assert.deepEqual(oku('24.12.26 14:00 sürüm planı'), { title: 'Sürüm planı', kind: 'meeting', day: gun(3), start: 840 });
  assert.deepEqual(oku('24.12’de 14:00 sürüm planı'), { title: 'Sürüm planı', kind: 'meeting', day: gun(3), start: 840 });
  assert.deepEqual(oku('yarın 14:00 v3.12 planı @Oda 3.12'), { title: 'V3.12 planı', kind: 'meeting', day: gun(1), start: 840, place: 'Oda 3.12' }, 'gün yazılıysa sayı tarih değildir');
  assert.deepEqual(oku('24.12 mm boruyu ölç'), { title: '24.12 mm boruyu ölç' });
});

test('tırnak içindeki cümle olduğu gibi başlık olur', () => {
  assert.deepEqual(oku('"yarın 14:00 ne olacak?"'), { title: 'yarın 14:00 ne olacak?' });
  assert.deepEqual(oku('“Batarya: ilk sürüm”'), { title: 'Batarya: ilk sürüm' });
});

test('cümleye yapıştırılan iş adresi ve “#31” görevi o işe bağlar', () => {
  const link = (iid: number) => ({ project: 'ekip/isler', iid, url: `https://git.test/ekip/isler/-/issues/${iid}`, state: 'opened' as const, due: null, spent: 0, estimate: 0 });
  const issue = (yazi: string) => (/(?:issues\/|#)(\d+)/.test(yazi) && Number(RegExp.$1) !== 99 ? link(Number(RegExp.$1)) : null);
  const oku = (metin: string) => {
    const q = parseQuick(metin, { today: PZT, projects: Object.values(s.projects), issue });
    return [q.title, q.link?.iid ?? null, q.marks.map((m) => `${m.kind} ${metin.slice(m.from, m.to)}`).join()];
  };
  assert.deepEqual(oku('#31 raporu yaz'), ['Raporu yaz', 31, 'issue #31']);
  assert.deepEqual(oku('raporu yaz https://git.test/ekip/isler/-/issues/31#note_4'), ['Raporu yaz', 31, 'issue https://git.test/ekip/isler/-/issues/31#note_4']);
  assert.deepEqual(oku('#99 raporu yaz'), ['#99 raporu yaz', null, ''], 'bulunamayan numara başlıkta kalır');
  assert.deepEqual(oku('#motor raporu yaz')[1], null, 'proje etiketi iş sanılmaz');
});

