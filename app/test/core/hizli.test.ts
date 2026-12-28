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
  // Saati yazılmış bir iş varsa gündür, pazarı anlatan söz değildir.
  for (const [x, title, start] of [['pazar toplantısı 11:00', 'Pazar toplantısı', 660], ['11:00 PAZAR TOPLANTISI', 'PAZAR TOPLANTISI', 660], ['pazar toplantımız 11:00', 'Toplantımız', 660], ['pazar maçı 19:00', 'Pazar maçı', 1140], ['pazar kahvaltisi 10:00', 'Pazar kahvaltisi', 600], ['pazar toplantı 11:00', 'Toplantı', 660]] as const) assert.deepEqual(oku(x), { title, kind: 'meeting', day: gun(6), start }, x);
  for (const x of ['pazar araştırması toplantısı 14:00', 'pazar analizi toplantısı 14:00', 'pazar payı sunumu 14:00']) assert.equal(oku(x).day, undefined, x);
  for (const x of ['pazar toplantısı', 'pazar toplantısının notlarını yaz', 'pazar raporunu yaz']) assert.deepEqual(oku(x), { title: x }, x);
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

test('günden ve saatten sonra kalan bağlaç ve ek başlıkta durmaz, “DA” gibi bir kod durur', () => {
  const toplanti = { title: 'Toplantı', kind: 'meeting', day: gun(1), start: 840 };
  for (const [metin, beklenen] of [
    ['Pazar günü de ölçüm yap', { title: 'Ölçüm yap', day: gun(6) }], ['PAZAR GÜNÜ DE ÖLÇÜM YAP', { title: 'ÖLÇÜM YAP', day: gun(6) }], ['pazar gunu de olcum yap', { title: 'Olcum yap', day: gun(6) }], ['yarın da test yap', { title: 'Test yap', day: gun(1) }], ['cuma da raporu gönder', { title: 'Raporu gönder', day: gun(4) }],
    ['haftaya da ölçüm yap', { title: 'Ölçüm yap', week: gun(7) }], ['24 Aralık’ta da ölçüm yap', { title: 'Ölçüm yap', day: gun(3) }], ['cumaya kadar da raporu bitir', { title: 'Raporu bitir', due: gun(4) }], ['yarın için rapor hazırla', { title: 'Rapor hazırla', day: gun(1) }], ['raporu yaz ve yarın gönder', { title: 'Raporu yaz ve gönder', day: gun(1) }],
    ['Yarın 14:00’teki toplantı', toplanti], ['Yarın 14.00’teki toplantı', toplanti], ["yarın 14:00'teki toplantı", toplanti], ['YARIN 14.00’TEKİ TOPLANTI', { ...toplanti, title: 'TOPLANTI' }], ['yarin 14.00teki toplanti', { ...toplanti, title: 'Toplanti' }], ['yarın saat 14’teki toplantı', toplanti], ['yarın 14’teki toplantı', toplanti], ['yarınki 14:00 toplantısı', { ...toplanti, title: '14:00 toplantısı' }], ['yarınki toplantı 14:00', toplanti], ['yarın ki toplantı 14:00', toplanti],
    ['cuma günkü 14:00 toplantısı', { ...toplanti, title: '14:00 toplantısı', day: gun(4) }], ['24 Aralık’taki 14:00 toplantısı', { ...toplanti, title: '14:00 toplantısı', day: gun(3) }], ['14:00’e toplantı koy', { title: 'Toplantı koy', kind: 'meeting', start: 840 }], ['yarın 14:00 için toplantı ayarla', { ...toplanti, title: 'Toplantı ayarla' }], ['toplantı için yarın 14:00', toplanti], ['yarın 14.00 toplantı', toplanti], ['toplantı yarın 14.30', { ...toplanti, start: 870 }],
    // Büyük harfle yazılmış kısaltma bağlaç değildir.
    ['yarın DA modülünü test et', { title: 'DA modülünü test et', day: gun(1) }], ['14:00 DA modülü testi', { title: 'DA modülü testi', kind: 'meeting', start: 840 }], ['yarın KI ölçümü', { title: 'KI ölçümü', day: gun(1) }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('son teslimin doğal söylenişleri okunur: “cuma akşamına kadar”, “yarına dek”, “gelecek haftaya kadar”', () => {
  for (const [metin, beklenen] of [
    // Günün bölümü güne bağlıdır, tek başına “akşamına kadar” diye kalmaz: söz başlıkta bütün durur.
    ['cuma akşamına kadar raporu yaz', { title: 'cuma akşamına kadar raporu yaz', due: gun(4) }], ['RAPORU YARIN AKŞAMINA KADAR YAZ', { title: 'RAPORU YARIN AKŞAMINA KADAR YAZ', due: gun(1) }], ['raporu cuma sabahina kadar yaz', { title: 'raporu cuma sabahina kadar yaz', due: gun(4) }], ['raporu 24 Aralık akşamına kadar yaz', { title: 'raporu 24 Aralık akşamına kadar yaz', due: gun(3) }],
    ['raporu yarın akşama kadar yaz', { title: 'Raporu akşama kadar yaz', due: gun(1) }], ['raporu cuma gün sonuna kadar yaz', { title: 'Raporu gün sonuna kadar yaz', due: gun(4) }], ['raporu cuma günü mesai bitimine kadar yaz', { title: 'Raporu mesai bitimine kadar yaz', due: gun(4) }],
    ['raporu cumaya dek yaz', { title: 'Raporu yaz', due: gun(4) }], ['raporu yarına değin bitir', { title: 'Raporu bitir', due: gun(1) }], ['raporu 24.12.2026’ya dek bitir', { title: 'Raporu bitir', due: gun(3) }], ['raporu 17:00’ye dek bitir', { title: 'raporu 17:00’ye dek bitir', due: PZT }], ['raporu cuma saat 17’ye dek bitir', { title: 'Raporu saat 17’ye dek bitir', due: gun(4) }],
    ['Rapor gelecek haftaya kadar bitsin', { title: 'Rapor bitsin', due: gun(7) }], ['raporu önümüzdeki haftaya dek yaz', { title: 'Raporu yaz', due: gun(7) }], ['raporu GELECEK HAFTAYA yetiştir', { title: 'Raporu yetiştir', due: gun(7) }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('gün ve hafta çıkınca bağlı sözü yarım kalmaz', () => {
  for (const [metin, beklenen] of [
    ['gelecek haftaya raporu yaz', { title: 'Raporu yaz', week: gun(7) }], ['raporu gelecek hafta içinde yaz', { title: 'Raporu yaz', week: gun(7) }], ['raporu bugün içerisinde yaz', { title: 'Raporu yaz', day: PZT }], ['bu hafta cuma raporu yaz', { title: 'Raporu yaz', day: gun(4) }], ['haftaya aynı gün raporu yaz', { title: 'Raporu yaz', day: gun(7) }], ['en erken cuma raporu yaz', { title: 'Raporu yaz', day: gun(4) }], ['toplantı yarın 14:00’te olsun', { title: 'Toplantı', kind: 'meeting', day: gun(1), start: 840 }],
    ['cuma akşamı ölçüm yap', { title: 'cuma akşamı ölçüm yap', day: gun(4) }], ['bugün boyunca ölçüm yap', { title: 'bugün boyunca ölçüm yap', day: PZT }], ['gelecek hafta sonu ölçüm yap', { title: 'gelecek hafta sonu ölçüm yap', week: gun(7) }], ['önümüzdeki hafta başında raporu yaz', { title: 'önümüzdeki hafta başında raporu yaz', week: gun(7) }], ['gelecek hafta içi ölçüm yap', { title: 'gelecek hafta içi ölçüm yap', week: gun(7) }], ['gelecek hafta sonu 14:00 toplantı', { title: 'Gelecek hafta sonu toplantı', kind: 'meeting', start: 840 }],
    ['cuma akşamı 7 buçukta toplantı', { title: 'Toplantı', kind: 'meeting', day: gun(4), start: 1170 }], ['yarın sabah ölçüm yap', { title: 'Sabah ölçüm yap', day: gun(1) }],
    // “Bu haftaya” gelecek hafta, “iki haftaya” haftaya değildir.
    ...['bu haftaya raporu yaz', 'raporu bu haftaya kadar yaz', 'iki haftaya kadar raporu yaz', '2 haftaya raporu bitir', 'bir haftaya kadar raporu yaz'].map((x) => [x, { title: x }] as const),
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('tarihin adı ve yanındaki gün adı da tarihle çıkar: “24 Aralık tarihinde”, “15 Ocak Cuma günü”', () => {
  const on5 = '2027-01-15', toplanti = (day: string) => ({ title: 'Toplantı', kind: 'meeting', day, start: 840 });
  for (const [metin, beklenen] of [
    ['24 Aralık günü raporu yaz', { title: 'Raporu yaz', day: gun(3) }], ['raporu 24 Aralık tarihinde yaz', { title: 'Raporu yaz', day: gun(3) }], ['24.12.2026 günü raporu yaz', { title: 'Raporu yaz', day: gun(3) }], ['RAPORU 24/12/26 TARİHİNDE YAZ', { title: 'RAPORU YAZ', day: gun(3) }], ['cuma civarında raporu yaz', { title: 'Raporu yaz', day: gun(4) }],
    ['raporu 24 Aralık tarihine kadar yaz', { title: 'Raporu yaz', due: gun(3) }], ['raporu 24.12.2026 tarihine kadar yaz', { title: 'Raporu yaz', due: gun(3) }], ['raporu 24 Aralık gününe kadar yaz', { title: 'Raporu yaz', due: gun(3) }],
    // Gün adı tarihi açıklar. Uzak bir tarihte de o haftanın cuması sanılmaz.
    ['24 Aralık Perşembe günü raporu yaz', { title: 'Raporu yaz', day: gun(3) }], ['15 Ocak Cuma günü raporu yaz', { title: 'Raporu yaz', day: on5 }], ['raporu 15 Ocak Cuma gününe kadar yaz', { title: 'Raporu yaz', due: on5 }], ['yarın (salı) raporu yaz', { title: 'Raporu yaz', day: gun(1) }],
    ...['15 Ocak Cuma 14:00 toplantı', 'cuma, 15 Ocak 14:00 toplantı', '15 ocak 2027 cuma günü saat 14:00’te toplantı', '15.01 Cuma 14:00 toplantı', '15.01.2027 cuma günü 14:00 toplantı', '15 Ocak günkü toplantı 14:00', '15 Ocak tarihli toplantı 14:00'].map((x) => [x, toplanti(on5)] as const),
    // Belgenin tarihi, işin günü değildir.
    ...['15 Ocak tarihli raporu gönder', '15.01.2027 tarihli raporu gönder'].map((x) => [x, { title: x }] as const), ['24 Aralık tarihindeki sunuma hazırlan', { title: '24 Aralık tarihindeki sunuma hazırlan', day: gun(3) }],
    // Çelişen gün adı sessizce düşmez.
    ['24 Aralık Cuma raporu yaz', { title: 'Cuma raporu yaz', day: gun(3) }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('istenmeyen ve seçenek bırakılan gün görevin günü olmaz', () => {
  for (const x of ['raporu yarına bırakma', 'raporu haftaya bırakma', 'haftaya kalmasın raporu yaz', 'raporu cumaya bırakmadan bitir', 'RAPOR YARINA KALMASIN', 'yarın olmazsa cuma raporu yaz', 'yarın mı cuma mı raporu yaz', 'yarın mı yoksa cuma mı raporu yaz', 'yarın olmaz raporu yaz']) assert.deepEqual(oku(x), { title: x }, x);
  for (const [metin, beklenen] of [
    ['raporu yarına bırakma bugün bitir', { title: 'Raporu bitir', day: PZT }], ['yarın olmaz cuma raporu yaz', { title: 'Raporu yaz', day: gun(4) }], ['yarın olmasın cuma olsun raporu yaz', { title: 'Raporu yaz', day: gun(4) }], ['yarın değil cuma raporu yaz', { title: 'Raporu yaz', day: gun(4) }],
    // Saat reddedilip başka bir gün söylenince eski günü de reddedilmiştir. Yalnız saat değiştiyse gün durur.
    ...['yarın 14:00 değil cuma 10:00 toplantı', 'yarın 14:00 olmaz, cuma 10:00 toplantı', 'toplantı cuma 10:00, yarın 14:00 değil'].map((x) => [x, { title: 'Toplantı', kind: 'meeting', day: gun(4), start: 600 }] as const), ['yarın 14:00 değil 15:00 toplantı', { title: 'Toplantı', kind: 'meeting', day: gun(1), start: 900 }],
    // Yönelme eki almayan günün ardındaki “bırakma” işin adıdır.
    ['yarın bırakma testi yap', { title: 'Bırakma testi yap', day: gun(1) }], ['cuma bırakma testi yap', { title: 'Bırakma testi yap', day: gun(4) }],
    // Olumsuz olan görevin kendisi: günü yine geçerlidir.
    ['raporu yarın gönderme', { title: 'Raporu gönderme', day: gun(1) }], ['raporu cumaya kadar silme', { title: 'Raporu silme', due: gun(4) }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('“cuma toplantısı” bir addır, geride yalnız “toplantısı” kalmaz', () => {
  const cuma = (title: string, start = 840) => ({ title, kind: 'meeting', day: gun(4), start });
  for (const [metin, beklenen] of [
    ['cuma toplantısı 14:00', cuma('Cuma toplantısı')], ['14:00 cuma toplantısı', cuma('Cuma toplantısı')], ['CUMA TOPLANTISI 14:00', cuma('CUMA TOPLANTISI')], ['cuma toplantisi 14.00', cuma('Cuma toplantisi')], ['cuma toplantısı 14:00 @Teams', { ...cuma('Cuma toplantısı'), place: 'Teams' }], ['cuma demosu 14:00', cuma('Cuma demosu')], ['cuma namazı 13:00', cuma('Cuma namazı', 780)], ['25 Aralık eğitimi 14:00', cuma('25 Aralık eğitimi')], ['cuma öğle toplantısı', cuma('Öğle toplantısı', 720)],
    ['cuma 14:00 toplantısı', cuma('14:00 toplantısı')], ['14:00 toplantısı cuma', cuma('14:00 toplantısı')], ['cuma 14:00 toplantısı var', cuma('14:00 toplantısı var')], ['cuma toplantısı', { title: 'cuma toplantısı', day: gun(4) }],
    ['pazartesi raporunu gönder', { title: 'pazartesi raporunu gönder', day: PZT }], ['salı listesini yazdır', { title: 'salı listesini yazdır', day: gun(1) }], ['cuma testlerinden sonra kartı sök', { title: 'cuma testlerinden sonra kartı sök', day: gun(4) }],
    // Ek zamana değil nesneye aitse gün çıkar.
    ['cuma raporu gönder', { title: 'Raporu gönder', day: gun(4) }], ['cuma testi tekrarla', { title: 'Testi tekrarla', day: gun(4) }], ['cuma türbini test et', { title: 'Türbini test et', day: gun(4) }], ['cuma günü raporunu gönder', { title: 'Raporunu gönder', day: gun(4) }], ['cuma Batarya toplantısı 14:00', { ...cuma('Batarya toplantısı'), projectId: batarya }],
    // Toplantının başka bir işi: günü görevin de günüdür, saati değildir.
    ...['cuma toplantısının notlarını yaz', 'cuma toplantısı için sunum hazırla', 'cuma sunumuna hazırlan', 'cuma 14:00 toplantısının sunumunu hazırla', '25 Aralık toplantısının tutanağını gönder', '25.12.2026 toplantısının tutanağını gönder'].map((x) => [x, { title: x, day: gun(4) }] as const), ['14:00 toplantısının notlarını yaz', { title: '14:00 toplantısının notlarını yaz' }],
    // Adın yanında işin kendi zamanı da yazıyorsa o geçerlidir.
    ['cuma raporunu yarın gönder', { title: 'Cuma raporunu gönder', day: gun(1) }], ['CUMA RAPORUNU YARIN GÖNDER', { title: 'CUMA RAPORUNU GÖNDER', day: gun(1) }], ['cuma eğitimi 14:00 yapılacak', cuma('Cuma eğitimi yapılacak')], ['cuma 13:00 raporunu 14:00’te konuş', cuma('13:00 raporunu konuş')], ['pazartesi raporunu cumaya kadar yaz', { title: 'Pazartesi raporunu yaz', due: gun(4) }],
    // O toplantıya kadar: son gün odur.
    ['raporu cuma toplantısına kadar bitir', { title: 'raporu cuma toplantısına kadar bitir', due: gun(4) }], ['yarınki toplantıya kadar raporu bitir', { title: 'yarınki toplantıya kadar raporu bitir', due: gun(1) }], ['raporu 14:00 toplantısına kadar bitir', { title: 'raporu 14:00 toplantısına kadar bitir', due: PZT }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('“en geç 14:00” toplantının saati değil, işin son saatidir', () => {
  for (const [metin, beklenen] of [
    ['raporu en geç 14:00’te gönder', { title: 'raporu en geç 14:00’te gönder', due: PZT }], ['RAPORU EN GEÇ 14:00 GÖNDER', { title: 'RAPORU EN GEÇ 14:00 GÖNDER', due: PZT }], ['raporu yarın en geç 14:00’te gönder', { title: 'Raporu en geç 14:00’te gönder', due: gun(1) }], ['en geç yarın 14:00’te raporu gönder', { title: '14:00’te raporu gönder', due: gun(1) }], ['raporu 14:00’e yetiştir', { title: 'raporu 14:00’e yetiştir', due: PZT }],
    ['yarın 14:00 toplantı', { title: 'Toplantı', kind: 'meeting', day: gun(1), start: 840 }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('“-ki” ile başka bir şeyi anlatan zaman başlıkta kalır, saati görevi toplantıya çevirmez', () => {
  for (const [x, day] of [['24 Aralık’taki sunuma hazırlan', gun(3)], ['yarınki sunuma hazırlan', gun(1)], ['bugünkü ölçümü raporla', PZT], ['cumadaki toplantının notlarını yaz', gun(4)], ['Yarın 14:00’teki toplantıya hazırlan', gun(1)], ['yarınki 14.00 toplantısının notlarını yaz', gun(1)]] as const) assert.deepEqual(oku(x), { title: x, day }, x);
  // İşin kendi zamanı da yazıyorsa o geçerlidir.
  for (const [metin, beklenen] of [
    ['cuma toplantısının notlarını yarın yaz', { title: 'Cuma toplantısının notlarını yaz', day: gun(1) }], ['yarın cumaki toplantıya hazırlan', { title: 'Cumaki toplantıya hazırlan', day: gun(1) }], ['yarınki toplantının notlarını cumaya kadar yaz', { title: 'Yarınki toplantının notlarını yaz', due: gun(4) }], ['yarınki ölçümü haftaya raporla', { title: 'Yarınki ölçümü raporla', week: gun(7) }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('sürüm, ölçü, oran ve adres tarih sanılmaz; tarih gibi yazılan tarihtir', () => {
  const saatli = (title: string, ek = {}) => ({ title, kind: 'meeting', start: 840, ...ek });
  for (const [metin, beklenen] of [
    ['14:00 3.8 sürümünü konuş', saatli('3.8 sürümünü konuş')], ['14:00 3.3 V testi', saatli('3.3 V testi')], ['14:00 3.3V testi', saatli('3.3V testi')], ['14:00 sürüm 3.8 planı', saatli('Sürüm 3.8 planı')], ['14:00 10.12 sürümü', saatli('10.12 sürümü')], ['14:00 10.12 voltluk kart', saatli('10.12 voltluk kart')], ['14:00 5.8 GHz anten testi', saatli('5.8 GHz anten testi')], ['14:00 %3.5 sapma', saatli('%3.5 sapma')],
    ['14:00 Python 3.12 geçişi', saatli('Python 3.12 geçişi')], ['14:00 192.168.1.10 adresini ayarla', saatli('192.168.1.10 adresini ayarla')], ['14:00 3.8.1 paketini kur', saatli('3.8.1 paketini kur')], ['14:00 5.1 ses testi', saatli('5.1 ses testi')], ['toplantı 14:00 1.5 saat', saatli('Toplantı', { duration: 90 })], ['14:00 1,5 saatlik toplantı', saatli('Toplantı', { duration: 90 })],
    ['Toplantı 24/12/26 saat 14:00', saatli('Toplantı', { day: gun(3) })], ['toplantı 24/12/2026 14:00', saatli('Toplantı', { day: gun(3) })], ['24/12/26 raporu hazırla', { title: 'Raporu hazırla', day: gun(3) }], ['24/12 raporu hazırla', { title: 'Raporu hazırla', day: gun(3) }], ['toplantı 3.1 14:00', saatli('Toplantı', { day: '2027-01-03' })], ['14:00 3.1’de toplantı', saatli('Toplantı', { day: '2027-01-03' })], ['14:00 24.12 toplantı', saatli('Toplantı', { day: gun(3) })], ['5.1.27 14:00 toplantı', saatli('Toplantı', { day: '2027-01-05' })],
    ['24/7 çalışan testi kur', { title: '24/7 çalışan testi kur' }], ['1/2 inç boru al', { title: '1/2 inç boru al' }], ['5/10/15 dk ölçüm al', { title: '5/10/15 dk ölçüm al' }], ['kart 3’te ölçüm yap', { title: 'kart 3’te ölçüm yap' }], ['hızı 3’te 1 düşür', { title: 'hızı 3’te 1 düşür' }], ['saat 3 yönünde çevir', { title: 'saat 3 yönünde çevir' }], ['yarın 12.30 sürümünü çıkar', { title: '12.30 sürümünü çıkar', day: gun(1) }],
  ] as const) assert.deepEqual(oku(metin), beklenen, metin);
});

test('günün bölümü saati doğru yarıya koyar, aralık ve son saat okunur', () => {
  const saat = (x: string) => { const q = oku(x); return [q.title, q.day ?? null, q.start ?? null, q.duration ?? null]; }, Y = gun(1);
  for (const [metin, beklenen] of [
    ['yarın öğleden sonra saat 3’te toplantı', ['Toplantı', Y, 900, null]], ['yarın öğleden sonra 3.30’da toplantı', ['Toplantı', Y, 930, null]], ['yarın akşam 8’de toplantı', ['Toplantı', Y, 1200, null]], ['YARIN AKŞAM 8’DE TOPLANTI', ['TOPLANTI', Y, 1200, null]], ['bu akşam 8’de toplantı', ['Toplantı', PZT, 1200, null]], ['yarın sabah 9’da toplantı', ['Toplantı', Y, 540, null]], ['yarın sabah saat 6’da toplantı', ['Toplantı', Y, 360, null]], ['cuma akşamı 7 buçukta toplantı', ['Toplantı', gun(4), 1170, null]], ['yarın öğleden önce 11:00 toplantı', ['Toplantı', Y, 660, null]], ['yarın öğlen toplantı', ['Toplantı', Y, 720, null]],
    ['14:00 ile 15:00 arası toplantı', ['Toplantı', null, 840, 60]], ['14:00’ten 15:30’a kadar toplantı', ['Toplantı', null, 840, 90]], ['yarın 14.00-15.30 toplantı', ['Toplantı', Y, 840, 90]], ['haftaya bugün 14:00 toplantı', ['Toplantı', gun(7), 840, null]],
    ['yarın 14’te 3 parça getir', ['3 parça getir', Y, 840, null]], ['toplantı yarın 14’te 3. katta', ['Toplantı', Y, 840, null]], ['yarın 3-4 arası toplantı', ['Toplantı', Y, 900, 60]], ['yarın saat 3-4 arası parça getir', ['Parça getir', Y, 900, 60]],
    // Saat olduğu söylenmeyen aralık adet de olabilir.
    ['yarın 3-4 arası parça getir', ['3-4 arası parça getir', Y, null, null]], ['cuma 10-12 arası örnek topla', ['10-12 arası örnek topla', gun(4), null, null]],
  ] as const) assert.deepEqual(saat(metin), beklenen, metin);
  // Saati olmayan bölüm başlıkta kalır, görevin son saati toplantı açmaz.
  assert.deepEqual(oku('yarın öğleden sonra raporu yaz'), { title: 'Öğleden sonra raporu yaz', day: Y });
  assert.deepEqual(oku('yarın 14:00’e kadar raporu gönder'), { title: '14:00’e kadar raporu gönder', due: Y });
  assert.deepEqual(oku('14:00’e kadar raporu gönder'), { title: '14:00’e kadar raporu gönder', due: PZT });
  // İki gün ya da iki saat tek kayda sığmaz: hiçbiri sessizce düşmez, cümle olduğu gibi kalır.
  for (const x of ['yarın ve cuma ölçüm yap', 'yarın veya cuma raporu yaz', '14:00 ve 16:00 toplantı', '14:00 ya da 15:00 toplantı']) assert.deepEqual(oku(x), { title: x }, x);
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

