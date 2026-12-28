import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTopic } from '../../src/core/chat/read.ts';
import { instant, type Day } from '../../src/core/dates.ts';
import { parseQuick } from '../../src/core/quick.ts';
import { clocksIn, daysIn, isTimeWord, numberDates } from '../../src/core/spoken.ts';
import { fold } from '../../src/core/text.ts';
import { blank, capsIn, clausesOf, isConditional, isDenied, isQuestion, quotesIn } from '../../src/core/turkish.ts';

const PZT: Day = '2026-12-21';
/** Kural Türkçe yazımda, işaretsiz yazımda ve büyük harfte aynı sonucu verir. */
const dene = (kural: (t: string) => boolean, evet: string, hayir: string) => {
  const halleri = (x: string) => [fold(x), fold(x.toLocaleUpperCase('tr-TR'))];
  for (const [liste, sonuc] of [[evet, true], [hayir, false]] as const) for (const x of liste.split('|')) for (const y of halleri(x)) assert.equal(kural(y), sonuc, `${kural.name}: ${x}`);
};

test('tırnak içi bulunur, kesme işareti tırnak sanılmaz', () => {
  const ic = (x: string) => quotesIn(x).map((q) => q.text);
  assert.deepEqual(['“a b” yazan', '"a" ve "b"', '„a b“', '«a b»', '‘a b’ yazan', "'a b' yazan", '‘Ece’nin raporu’ yazan'].map(ic), [['a b'], ['a', 'b'], ['a b'], ['a b'], ['a b'], ['a b'], ['Ece’nin raporu']]);
  for (const x of ['Ece’nin raporu Ali’de', "14'te 15'te", 'T-38’in “', '“”']) assert.deepEqual(ic(x), [], x);
  const x = 'şu “eski mesaj” yazan';
  assert.deepEqual([blank(x, quotesIn(x)), blank(x, quotesIn(x)).length], [`şu ${' '.repeat(12)} yazan`, x.length], 'yerler kaymaz');
});
test('büyük yazılmış “DA” ve “KI” bir addır, tamamı büyük yazılan cümlede bağlaçtır', () => {
  const adlar = (x: string) => capsIn(x).map((c) => x.slice(c.from, c.to));
  assert.deepEqual([adlar('yarın DA kartını test et'), adlar('KI modülü'), adlar('YARIN DA TEST ET'), adlar('yarın da test et'), adlar('ADA’DA test')], [['DA'], ['KI'], [], [], []]);
});
test('cümle bağlaçtan, virgülden ve noktadan bölünür; saat, ondalık sayı ve sıra sayısı bölünmez', () => {
  for (const [x, parcalar] of [
    ['toplanti iptal ama yarin yapacagiz', ['toplanti iptal', 'ama yarin yapacagiz']], ['geldi, gitti', ['geldi', 'gitti']], ['saat 14.00. yarin 3,5 v', ['saat 14.00.', 'yarin 3,5 v']], ['3. kat ve 2. oda', ['3. kat', 've 2. oda']],
    ['bitti\nyarin', ['bitti', 'yarin']], ['iptal edildi fakat yeniden, halbuki', ['iptal edildi', 'fakat yeniden', 'halbuki']], ['amator verici', ['amator verici']],
  ] as const) assert.deepEqual(clausesOf(x), parcalar, x);
});
test('olumsuzluk, soru ve koşul sözcüğün ekinden anlaşılır; benzeyen sözcükler karışmaz', () => {
  dene(isDenied, 'edilmedi|etmiyoruz|yapılmayacak|olmaz|göndermeyin|değil|değilmiş|gelmemiş|yapılmamalı|hazırlayamam|olmasın|gelmesinler|etmeyelim|yapamadım|göremiyorum|gerek kalmadı', 'edildi|yapılmasına|göndermem lazım|çalışmam bitti|tamam|toplama|deneme|kademe|program|ölçümü|sistemi|karşılaştırma|yapmalı|milyon|kamyon|akademi|madde|malzeme|gelmeden|temmuz|alarmı|yazılımı|değişim');
  dene(isQuestion, 'olur mu|olurmu|var mı|geldi mi|bakar mısın|uygun mudur|yapalım mı|gelecek mi|iptal mi oldu|bakabilir misiniz|yapıyor muyuz|gelir?', 'ölçümü|sistemi|müdür|minik|yazılımı|kısmı|elemanı|mühendis|bakımı|tamamı|filmi');
  dene(isConditional, 'olursa|edilirse|varsa|yoksa|iptalse|gelmezse|gelecekse|yapılmışsa|bittiyse|kötüyse|uygunsanız|müsaitse|eğer|yapacak ise|yağarsa|gerekirse', 'bursa|borsa|kursa|neyse|öyleyse|masa|kısa|dersi|versin|oysa');
});
test('gün adı, ay ve “haftaya” okunur; ek günü mü yoksa başka bir şeyi mi anlattığını söyler', () => {
  const gunler = (x: string) => daysIn(fold(x), PZT, 'ahead').map((d) => [d.day.slice(5), ...(['past', 'ki', 'away', 'about', 'every', 'market', 'part'] as const).filter((k) => d[k])]);
  for (const [x, sonuc] of [
    ['yarın', [['12-22']]], ['YARIN', [['12-22']]], ['yarin', [['12-22']]], ['cumaya', [['12-25']]], ['cumartesi', [['12-26']]], ['haftaya cuma', [['01-01']]], ['gelecek hafta salı', [['12-29']]], ['haftaya bugün', [['12-28']]], ['24 Aralık', [['12-24']]], ['24 aralığa', [['12-24']]], ['5 Ocak 2027', [['01-05']]],
    ['yarınki', [['12-22', 'ki']]], ['yarın ki', [['12-22', 'ki']]], ['cuma günkü', [['12-25', 'ki']]], ['24 Aralık’taki', [['12-24', 'ki']]], ['cumadan', [['12-25', 'away']]], ['cumanın', [['12-25', 'about']]], ['cumalık', [['12-25', 'about']]], ['cuma ile ilgili', [['12-25', 'about']]],
    ['her cuma', [['12-25', 'every']]], ['cuma günleri', [['12-25', 'every']]], ['dün', [['12-20', 'past']]], ['geçen cuma', [['12-18', 'past']]], ['pazar', [['12-27', 'market']]], ['pazar günü', [['12-27']]], ['pazar araştırması', []], ['bu akşam', [['12-21', 'part']]],
    ['25-27 Aralık', []], ['cumartesinde', [['12-26']]], ['31 Şubat', []], ['T-24 Aralık', []], ['yarına', [['12-22']]], ['yarında', [['12-22']]], ['yarıntı', []], ['salıncak', []],
  ] as const) assert.deepEqual(gunler(x), sonuc, x);
});
test('rakamla yazılan tarih; ölçü, sürüm, adres ve oran değildir', () => {
  const tarihler = (x: string) => numberDates(fold(x), PZT).map((d) => [d.date, d.month, d.year, d.full || d.cased || d.named, d.ratio]);
  for (const [x, sonuc] of [
    ['24.12', [[24, 12, null, true, false]]], ['24/12/26', [[24, 12, 2026, true, false]]], ['24.12.2026’da', [[24, 12, 2026, true, false]]], ['3.8', [[3, 8, null, false, false]]], ['3.8’de', [[3, 8, null, true, false]]], ['3.8 günü', [[3, 8, null, true, false]]], ['24.12.2026 saat: 14:00', [[24, 12, 2026, true, false]]],
    ['24/7', [[24, 7, null, false, true]]], ['1/2', [[1, 2, null, false, true]]],
    ...['3.8 sürümünü', 'sürüm 3.8’i', '3.3 V', '3.3 voltluk', '1.5 saat', '1/2 inç', '%3.5', '192.168.1.10', '10.1.1', 'v3.8', 'T-3.8', '#3.8', '5/10/15', '32.12', '24.13', '24.12-26.12', '3.8.0.1', '12.5 mm'].map((y) => [y, []] as const),
  ] as const) assert.deepEqual(tarihler(x), sonuc, x);
});
test('saatin yazımı, ekleri ve aralığı; süre, sürüm ve oran değildir', () => {
  const saatler = (x: string) => clocksIn(fold(x)).map((c) => [c.start / 60, c.end && c.end / 60, c.form, ...(['ki', 'until', 'away'] as const).filter((k) => c[k])]);
  for (const [x, sonuc] of [
    ['14:00', [[14, null, 'sure']]], ['14.00', [[14, null, 'dotted']]], ['saat 14', [[14, null, 'sure']]], ['14’te', [[14, null, 'bare']]], ['14 te', [[14, null, 'bare']]], ['saat 3’te', [[15, null, 'sure']]], ['saat 03.00’te', [[3, null, 'sure']]], ['akşam 8’de', [[20, null, 'sure']]], ['SABAH 9’DA', [[9, null, 'sure']]], ['9 buçukta', [[9.5, null, 'sure']]], ['öğleden sonra 3 buçukta', [[15.5, null, 'sure']]], ['öğlen', [[12, null, 'noon']]],
    ['14:00’teki', [[14, null, 'sure', 'ki']]], ['14.00’e kadar', [[14, null, 'dotted', 'until']]], ['14.00 a kadar', [[14, null, 'dotted', 'until']]], ['14.00’ten sonra', [[14, null, 'dotted', 'away']]],
    ['14:00-15:30', [[14, 15.5, 'sure']]], ['14.00 ile 15.00 arası', [[14, 15, 'dotted']]], ['14:00’ten 15:30’a kadar', [[14, 15.5, 'sure']]], ['14-15 arası', [[14, 15, 'bare']]], ['saat 14-15', [[14, 15, 'sure']]], ['14.00’ten 15.30’a', [[14, null, 'dotted', 'away'], [15.5, null, 'dotted']]],
    ['24.12 saat 14:00', [[14, null, 'sure']]], ['24 Aralık 2026 saat 14’te', [[14, null, 'sure']]], ['Saat: 14.00', [[14, null, 'sure']]], ['14.00 A blokta', [[14, null, 'dotted']]], ['14’te 3 parça', [[14, null, 'bare']]], ['14’te 3. katta', [[14, null, 'bare']]], ['14 te 2 kişi', [[14, null, 'bare']]],
    ...['1 saat 15 dakika', 'iki saat 15 dk', 'saat 3 yönünde', '3’te 1', '3’te 1’i', '10’da 9’unda', '3’te 1 oranında', '5’te 3.', '4 te 1 i', '12.50 V', '2.10 sürümünü', 'sürüm 2.10', '%14.00', '10.20.30.40', '25:00', '14:75', 'akşam 8 kişi', 'öğle yemeği', 'öğleden önce', 'öğle arasında', '3 adet'].map((y) => [y, []] as const),
  ] as const) assert.deepEqual(saatler(x), sonuc, x);
});
test('tarih ile saat nasıl yazılırsa yazılsın Hızlı ekle ve Chat aynı zamanı okur, başlıkta artık kalmaz', () => {
  const sohbet = (text: string) => readTopic([{ id: 'a', room: 'R', at: instant(PZT, 600), edited: 0, root: null, from: 'U02', text: `@ben ${text}`, mentions: ['U01'], files: [], quotes: [] }], { me: 'U01', kind: 'channel', now: instant(PZT, 700), names: (id) => id }).actions[0]!;
  const ayni = (x: string, ad: string) => {
    const q = parseQuick(x, { today: PZT, projects: [] }), a = sohbet(x);
    assert.deepEqual([q.title, q.day, q.start], [ad, '2026-12-24', 840], `Hızlı ekle: ${x}`);
    assert.deepEqual([a.title, a.when?.day, a.when?.start], [ad, '2026-12-24', 840], `Chat: ${x}`);
  };
  for (const gun of ['24 Aralık', '24 aralik 2026', '24.12.2026', '24/12/26', '24.12', 'Perşembe günü', '24 Aralık 2026 Perşembe', '24.12.2026 tarihinde', '24 Aralık’ta', '24.12.2026’da']) for (const ara of [' ', ', ', ' saat ', ', saat ', ' - ', ' saat: ']) for (const saat of ['14:00', '14.00', '14.00’te', '14.00–15.00']) {
    ayni(`Toplantı ${gun}${ara}${saat}`, 'Toplantı');
    ayni(`${gun}${ara}${saat} toplantı var`, 'Toplantı var');
  }
  // Davetteki etiketler zamanla birlikte çıkar, bir adın parçası olan durur.
  for (const x of ['Batarya toplantısı, Tarih: 24.12.2026, Saat: 14:00', 'BATARYA TOPLANTISI - TARİH: 24 ARALIK 2026 - SAAT: 14.00-15.00', 'Batarya toplantısı tarih ve saat: 24/12/2026 14:00', 'Batarya toplantısı Zaman: Perşembe 14:00']) ayni(x, x.startsWith('BAT') ? 'BATARYA TOPLANTISI' : 'Batarya toplantısı');
  ayni('Toplantı tarihi: 24.12.2026 14:00', 'Toplantı tarihi');
  assert.deepEqual([parseQuick('rapor, son gün: perşembe', { today: PZT, projects: [] }).due, parseQuick('raporu hazırla son tarih: 24.12.2026', { today: PZT, projects: [] }).due], ['2026-12-24', '2026-12-24']);
});
test('zaman söyleyen sözcük eki ne olursa olsun tanınır, başka sözcük zaman sanılmaz', () => {
  for (const x of ['6', '17.00', '17.00–17.30', '05.01.2027', '5/1/27', '2027', '15.00’e', 'Ocak’ın', 'ocağa', 'şubata', 'ayın', '6’sına', 'günü', 'gününe', 'haftanın', 'sonrasına', 'arasındaki', 'öğleden', 'akşamüstüne', 'beşe', 'dörde', 'buçuk', 'yarınki', 'cumaya', 'ertesi', 'üç', 'günlüğüne', 'erkene', 'İLERİ']) assert.ok(isTimeWord(fold(x).replace(/[’']/g, '')), x);
  for (const x of ['3.8', '431', '#431', 'v3.8', 'oda', 'toplantı', 'müşteri', 'veli', 'rapor', 'günlük defteri', 'sonuç', 'ikili', 'onarım', 'salıncak', 'pazarlama', 'başkan', 'bataryaya']) assert.ok(!isTimeWord(fold(x)), x);
});
