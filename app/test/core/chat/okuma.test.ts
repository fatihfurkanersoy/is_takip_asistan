import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeTopic, partOf, topicQuestion } from '../../../src/core/chat/ai.ts';
import { readTopic, type ReadContext } from '../../../src/core/chat/read.ts';
import { verdictsIn } from '../../../src/core/chat/verdict.ts';
import type { Post } from '../../../src/core/chat/types.ts';
import { whens } from '../../../src/core/chat/when.ts';
import { instant } from '../../../src/core/dates.ts';
import { fold } from '../../../src/core/text.ts';

const SALI = '2026-12-22', soru: ReadContext = { me: 'U01', kind: 'channel', now: instant(SALI, 700), names: (id) => id };
const mesaj = (id: string, text: string, dk = 600, from = 'U02'): Post => ({ id, room: 'R', at: instant(SALI, dk), edited: instant(SALI, dk), root: id === 'a' ? null : 'a', from, text, mentions: text.includes('@ben') ? ['U01'] : [], files: [], quotes: [] });
const oku = (text: string) => readTopic([mesaj('a', text)], soru).actions.map((a) => [a.kind, a.state, a.when]);

const YARIN = { day: '2026-12-23', start: 840, end: null };

test('davette geçen sürüm numarası toplantının saati sanılmaz', () => {
  for (const x of ['v2.10 sürümünü', '2.10 sürümünü', '2.10 sürümündeki hatayı', '2.10 versiyonunu', 'sürüm 2.10’u']) assert.deepEqual(oku(`@ben yarın 14.00’te toplantı var, ${x} konuşacağız.`), [['meeting', 'sure', YARIN]], x);
  // Toplantının kendi adı “sürüm toplantısı” olabilir, saati düşmez.
  for (const x of ['14.00', '14:00', '14.00’te', 'saat 14.00']) assert.deepEqual(oku(`@ben yarın ${x} sürüm toplantısı var.`), [['meeting', 'sure', YARIN]], x);
});
test('sürüm ve ölçü saat değildir, yanındaki gün durur', () => {
  const saat = (x: string) => whens(x, SALI).map((w) => [w.day, w.start]);
  for (const x of ['Sürüm 2.10 yarın çıkacak', 'Yarın 2.10 sürümü çıkacak', 'Yarın 12.50 voltluk kaynağı getir', 'Yarın 12.50 V ile deneriz']) assert.deepEqual(saat(x), [['2026-12-23', null]], x);
  assert.deepEqual(saat('Sürüm yarın 14.30’da çıkacak'), [['2026-12-23', 870]]);
  assert.deepEqual(saat('Sürümü 2.10’da yayınlarız'), [[null, 130]], '“2.10’da” saattir');
});
test('“ölçümü” ve “sistemi” soru sanılmaz; davet kesin kalır, yanıtım isteği kapatır', () => {
  for (const x of ['ölçümü', 'yeni sürümü', 'sistemi', 'bakımı', 'alarmı']) assert.deepEqual(oku(`@ben yarın 14.00’te toplantı var, ${x} konuşacağız.`), [['meeting', 'sure', YARIN]], x);
  const [is] = readTopic([mesaj('a', '@ben ölçümü gönderir misin?'), mesaj('b', 'Ölçümü gönderdim.', 650, 'U01')], soru).actions;
  assert.deepEqual([is!.kind, is!.state, is!.waits], ['task', 'done', false]);
  assert.equal(readTopic([mesaj('a', 'Yarın sahada ölçüm var.'), mesaj('b', 'Ölçümü ben yaparım.', 650, 'U01')], soru).mine, true);
  // Ayrı ve bitişik yazılan soru eki tanınır.
  for (const x of ['toplantı olur mu', 'toplantı olurmu', 'toplantı var mı', 'toplantı yapalımmı']) assert.deepEqual(oku(`@ben yarın 14.00’te ${x}`), [['note', 'unsure', YARIN]], x);
});
/** Konuşma: ilk satır daveti yapanın, sonrakiler sırayla. Başında kimlik yazan satır o kişinindir. */
const konus = (...satirlar: string[]) => readTopic(satirlar.map((x, i) => { const [, kim, text] = /^(?:(U\d\d): )?(.*)$/s.exec(x)!; return mesaj(i ? `y${i}` : 'a', text!, 600 + i * 5, kim ?? 'U02'); }), soru).actions;
const durum = (...satirlar: string[]) => { const [a] = konus(...satirlar); return a && [a.kind, a.state, a.badge, a.when]; };
const SURE = ['meeting', 'sure', null, YARIN], IPTAL = ['note', 'off', 'İptal', YARIN], DAVET = '@ben yarın 14.00’te toplantı var.';

test('iptal edildiği söylenen toplantı düşer; edilmediği, sorulduğu ya da koşula bağlandığı söylenen durur', () => {
  for (const x of ['Toplantı iptal edildi.', 'TOPLANTI İPTAL EDİLDİ', 'toplanti iptal', 'Toplantıyı iptal ettik.', 'Toplantı iptal oldu, kusura bakmayın.', 'Toplantıyı iptal ediyorum.', 'Yarınki toplantı iptal!', 'Toplantıyı yapmıyoruz.', 'Toplantı yapılmayacak.', 'Toplantı iptal oldu, haberiniz var mı?', 'Maalesef toplantı iptal edilmek zorunda kaldı.']) assert.deepEqual(durum(DAVET, x), IPTAL, x);
  for (const x of [
    'Toplantı iptal edilmedi.', 'TOPLANTI İPTAL EDİLMEDİ', 'toplanti iptal edilmedi', 'Toplantıyı iptal etmiyoruz.', 'Toplantı iptal değil.', 'Toplanti iptal degil', 'Toplantıyı iptal etmedik, bekliyoruz.', 'Toplantı iptal olmadı.', 'Toplantı iptal edilmeyecek.', 'Toplantıyı iptal etmeyelim.', 'Toplantı iptal edilmiş değil.', 'Toplantıyı iptal etmeye gerek yok.',
    'Toplantı iptal mi?', 'toplanti iptal mi', 'Toplantı iptal mı oldu?', 'Toplantı iptal edildi mi?', 'Yağmur yağarsa toplantı iptal olur.', 'Toplantı iptal edilirse haber veririm.', 'Toplantı iptal olabilir.', 'Toplantıyı iptal etmek istemiyorum.', 'Siparişi iptal ettik.', 'Bileti iptal ettim, toplantıya arabayla geleceğim.',
  ]) assert.deepEqual(durum(DAVET, x), SURE, x);
  // Aynı mesajda.
  assert.deepEqual([durum('@ben yarın 14.00’teki toplantı iptal edilmedi.'), durum('@ben yarın 14.00’teki toplantı iptal edildi.')], [SURE, IPTAL]);
  assert.deepEqual(durum('@ben siparişi iptal ettik, yarın 14.00’te toplantı var.'), SURE, 'iptal edilen başka bir şeydir');
});
test('ne … ne de, koşul, olasılık ve iptal etme isteği kesinleşen daveti düşürmez', () => {
  for (const x of [
    'Ne toplantı ne de eğitim iptal edildi.', 'Toplantı ne iptal edildi ne de ertelendi.',
    'NE TOPLANTI NE DE SUNUM IPTAL EDILDI', 'Toplantı iptal edilse de gelin.', 'Toplantı iptal olsa bile görüşelim.',
    'Toplantı iptal edilmese de ararım.', 'Toplantı iptal edilseydi seni arardım.', 'Toplantıyı iptal etme.',
    'Toplantı iptal edilmiş olabilir.', 'Toplantı iptal edilecek gibi görünüyor.', 'Toplantının iptal edilme ihtimali var.',
    'Sanırım toplantı iptal edildi.', 'Toplantı iptal edilmek üzere.',
  ]) assert.deepEqual(durum(DAVET, x), SURE, x);
  for (const x of ['Toplantı iptal olacak.', 'Toplantı iptal edilebilir dedik ama sonunda iptal edildi.', 'Toplantı iptal edildi, ne yapacağız?'])
    assert.deepEqual(durum(DAVET, x), IPTAL, x);
});
test('olasılık karar değildir: iptali geri almaz, saati kesinleştirmez, kendinden önceki kararı da gizlemez', () => {
  // “Belki” sonraki cümlenindir, arada virgül olmasa da iptal kesindir.
  for (const x of ['Toplantıyı iptal ettik belki haftaya yaparız.', 'Toplantı iptal belki cuma yaparız', 'Toplantı iptal edildi muhtemelen haftaya yapacağız.', 'Toplantı iptal, belki haftaya konuşuruz.']) assert.deepEqual(durum(DAVET, x), IPTAL, x);
  for (const x of ['Toplantı iptal oldu ama belki yeniden yapılacak.', 'Toplantı iptal oldu, sanırım haftaya yapacağız.']) assert.equal(durum(DAVET, x)![1], 'off', x);
  // İhtimal hangi sözle ve nerede söylenirse söylensin.
  for (const x of ['Toplantı büyük ihtimalle iptal.', 'Herhalde toplantı iptal.', 'Toplantı iptal oldu galiba.', 'Muhtemelen toplantıyı iptal edeceğiz.', 'Toplantı iptal olmuş olabilir.', 'Sanırım yarın toplantı yok.', 'Belki yarın görüşmeyeceğiz.', 'Yarın toplantı yapmıyoruz sanırım.']) assert.deepEqual(durum(DAVET, x), SURE, x);
  // Yeni saat yalnız olasılıksa ne eskisi ne yenisi kesindir.
  for (const x of ['Toplantı muhtemelen 15.00’e alınacak.', 'Sanırım toplantı ertelendi.', 'Toplantı ertelendi galiba.']) assert.equal(durum(DAVET, x)![1], 'unsure', x);
  for (const x of ['@ben belki yarın 14.00’te toplantı yapacağız.', '@ben muhtemelen yarın 14.00’te toplantı var.', '@ben yarın 14.00’te toplantı var sanırım.']) assert.equal(durum(x)![1], 'unsure', x);
  for (const x of ['@ben yarın 14.00’te toplantı var, belki biraz uzar.', '@ben yarın 14.00’te toplantı var. Belki Ece de gelir.']) assert.deepEqual(durum(x), SURE, x);
  assert.equal(durum('@ben yarın 14.00’te toplantı yapalım mı?', 'U01: Herhalde olur.')![1], 'unsure');
  // “Galiba çözüldü” konuyu kapatmaz.
  assert.deepEqual([konus('Kart açılmıyor.', 'Galiba çözüldü.')[0]!.state, konus('Kart açılmıyor.', 'Çözüldü.')[0]!.state], ['open', 'done']);
});
test('karşıtlık bağlacından sonra gelen son karar geçerlidir', () => {
  // İptalin ardından yeniden yapılacağı söylenen toplantı iptal görünmez. Saati yazmıyorsa belirsizdir.
  for (const x of ['Toplantı iptal edildi ama tekrar yapılmasına karar verildi.', 'TOPLANTI İPTAL EDİLDİ AMA TEKRAR YAPILMASINA KARAR VERİLDİ', 'toplanti iptal edildi fakat yeniden yapilacak', 'Toplantı iptal olmuştu ancak yapıyoruz.', 'Toplantıyı iptal etmiştik, vazgeçtik, yapacağız.'])
    assert.deepEqual(durum(DAVET, x)?.slice(0, 3), ['note', 'unsure', 'Saat belirsiz'], x);
  assert.deepEqual(durum(DAVET, 'Toplantı iptal edildi ama yarın 16.00’da tekrar yapılmasına karar verildi.'), ['meeting', 'sure', null, { day: YARIN.day, start: 960, end: null }]);
  assert.deepEqual(durum(DAVET, 'Toplantı yapılacaktı ama iptal edildi.'), IPTAL);
  assert.deepEqual(durum(DAVET, 'Toplantı iptal değildi ama az önce iptal edildi.'), IPTAL);
  assert.deepEqual(durum('@ben yarın 14.00’te toplantı vardı ama iptal edildi.'), IPTAL);
  // Ayrı mesajlarda da son karar geçerlidir.
  assert.deepEqual(durum(DAVET, 'Toplantı iptal.', 'Pardon, toplantı iptal değilmiş.'), SURE);
  assert.deepEqual(durum(DAVET, 'Toplantı iptal.', 'Toplantı iptal edilmedi, yarın 15.00’te yapıyoruz.'), ['meeting', 'sure', null, { day: YARIN.day, start: 900, end: null }]);
  assert.deepEqual(durum(DAVET, 'Toplantı iptal edilmedi.', 'Toplantı iptal edildi.'), IPTAL);
});
test('saatin kesin olmadığı söylenince toplantı belirsizdir, kesinleşince eklenebilir', () => {
  const gun = { day: YARIN.day, start: null, end: null }, belirsiz = (when: unknown) => ['note', 'unsure', 'Saat belirsiz', when];
  for (const x of ['Yarın 14.00 toplantı var ama saat kesin değil.', 'YARIN 14.00 TOPLANTI VAR AMA SAAT KESİN DEĞİL', 'yarin 14.00 toplanti var ama saat kesin degil', 'Yarın 14.00’te toplantı var fakat saati netleşmedi.', 'Yarın 14.00 gibi toplantı var, saat daha belli değil.', 'Yarın 14.00’te toplantı var ancak saat değişebilir.']) assert.deepEqual(durum(`@ben ${x}`), belirsiz(YARIN), x);
  assert.deepEqual(durum(DAVET, 'Saat kesin değil, haber vereceğim.'), belirsiz(YARIN));
  assert.deepEqual(durum(DAVET, 'Saat kesin değil.', 'Saat kesinleşti, 15.00.'), ['meeting', 'sure', null, { day: YARIN.day, start: 900, end: null }]);
  for (const x of ['@ben yarın 14.00’te toplantı var, yeri kesin değil.', '@ben yarın 14.00’te toplantı var, konu daha belli değil.', '@ben yarın 14.00’te toplantı var, kesin.']) assert.deepEqual(durum(x), SURE, x);
  assert.deepEqual(durum('@ben yarın saat belli değil ama toplantı var.'), belirsiz(gun));
  // Ertelendiği söylenip yenisi yazılmayan saat artık geçerli değildir, ertelenmediği söylenen durur.
  assert.deepEqual(durum(DAVET, 'Toplantı ertelendi, yeni saati yazacağım.'), belirsiz(YARIN));
  for (const x of ['Toplantı ertelenmedi, aynı saatte.', 'Saat değişmedi, 14.00.', 'Ertelemiyoruz.', 'Toplantı ertelendi mi?']) assert.deepEqual(durum(DAVET, x), SURE, x);
  // “Uygun değil” onay değildir.
  assert.deepEqual([durum('@ben yarın 14.00’te toplantı yapalım mı?', 'U03: Bana uygun değil.')?.[1], durum('@ben yarın 14.00’te toplantı yapalım mı?', 'U03: Bana uygun.')?.[1]], ['unsure', 'sure']);
});
test('günün bölümü tek başına saat değildir, saatle birlikte doğru yarıyı seçer', () => {
  const oku1 = (x: string) => whens(x, SALI).map((w) => [w.day, w.start, w.end]), YRN = YARIN.day;
  for (const [x, start] of [
    ['Yarın öğleden önce', null], ['YARIN ÖĞLEDEN ÖNCE', null], ['yarin ogleden once', null], ['Yarın öğleden sonra', null], ['Yarın sabah', null], ['Yarın akşam', null], ['Yarın öğlen', 720], ['yarın öğle', 720], ['Yarın öğle yemeğinde', null], ['Yarın öğle arasından sonra', null],
    ['Yarın öğleden sonra saat 3’te', 900], ['YARIN ÖĞLEDEN SONRA SAAT 3’TE', 900], ['yarin ogleden sonra saat 3te', 900], ['Yarın öğleden sonra 3’te', 900], ['Yarın öğleden sonra 3 buçukta', 930], ['Yarın öğleden sonra 14.30’da', 870], ['Yarın öğleden önce saat 11’de', 660], ['Yarın akşam 8’de', 1200], ['Yarın akşam 7.30’da', 1170], ['Yarın sabah 9’da', 540], ['Yarın sabah saat 6’da', 360],
    ['Yarın saat 3’te', 900], ['Yarın saat 9 buçukta', 570], ['Yarın saat 14’te', 840], ['Yarın 14’te', 840], ['Yarın saat 9', 540], ['Yarın saat 03.00’te', 180], ['Yarın saat 0’da', 0],
  ] as const) assert.deepEqual(oku1(x), [[YRN, start, null]], x);
  assert.deepEqual([oku1('Cuma 14.00’ten 15.30’a kadar'), oku1('Yarın 14.00 ile 15.00 arasında'), oku1('Yarın 14.00-15.30')], [[['2026-12-25', 840, 930]], [[YRN, 840, 900]], [[YRN, 840, 930]]]);
  assert.equal(whens('Cuma 14.00’ten 15.30’a kadar', SALI)[0]!.until, false, 'aralığın sonu son tarih değildir');
  // Süre ve sayı saat değildir.
  for (const x of ['1 saat 15 dakika sürer', '2 saat 30 dk', 'kart 14’te kaldı', 'saat 3 yönünde dönsün']) assert.deepEqual(oku1(x).filter(([, start]) => start !== null), [], x);
  assert.deepEqual([durum('@ben yarın öğleden önce toplantı var.'), durum('@ben yarın öğleden sonra toplantı var.')], Array(2).fill(['note', 'unsure', 'Saat belirsiz', { day: YRN, start: null, end: null }]));
  assert.deepEqual(durum('@ben yarın öğleden sonra saat 3’te toplantı var.'), ['meeting', 'sure', null, { day: YRN, start: 900, end: null }]);
  assert.equal(konus('@ben yarın öğleden sonra saat 3’te toplantı var.')[0]!.title, 'Toplantı var', 'saatin parçaları başlıkta kalmaz');
  assert.deepEqual(durum('@ben yarın 14.00 ya da 15.00’te toplantı var.')?.slice(0, 3), ['note', 'unsure', 'Saat belirsiz'], 'iki seçenekten biri kesin saat değildir');
});
test('olumsuz ve soru cümlesi işi bitirmez, üstlenmez, istemez', () => {
  const is = (...x: string[]) => konus(...x).find((a) => a.id === 'task-1'), not = (x: string) => konus(x).at(-1)!;
  assert.equal(is('@ben raporu gönderir misin?', 'U01: Henüz göndermedim.')!.state, 'open');
  assert.equal(is('@ben raporu gönderir misin?', 'U01: Gönderdim.')!.state, 'done');
  assert.equal(is('@ben raporu göndermen gerekmiyor.'), undefined, 'gerekmeyen iş istenmiş sayılmaz');
  assert.ok(is('@ben raporu göndermen gerekiyor.'));
  assert.deepEqual(['Kablo sorunu çözüldü.', 'Kablo sorunu çözüldü mü?', 'Kablo sorunu çözülmedi.'].map((x) => not(x).state), ['done', 'open', 'open']);
  assert.deepEqual(['U01: Raporu ben hazırlarım.', 'U01: Raporu ben hazırlayamam.', 'U01: Raporu ben yapmıyorum.'].map((x) => readTopic([mesaj('a', 'Raporu kim hazırlayacak?'), mesaj('b', x.slice(5), 605, 'U01')], soru).mine), [true, false, false]);
  // Ertelenmeyen teslim takvimde kalır, ertelenen gelişmedir.
  assert.deepEqual(['Sürüm cumaya kadar çıkacak, ertelenmedi.', 'Sürüm cumaya kadar çıkacaktı, ertelendi.'].map((x) => [not(x).column, !!not(x).when]), [['dates', true], ['news', false]]);
});
test('toplantının yeni zamanı edilgen fiille de, yalnız günle de anlaşılır; başka bir şeyin saati toplantıya geçmez', () => {
  const CUMA = '2026-12-25', yeni = (day: string, start: number) => ['meeting', 'sure', null, { day, start, end: null }], belirsiz = (when: unknown) => ['note', 'unsure', 'Saat belirsiz', when];
  for (const x of ['Toplantı cuma 15.00’e ertelendi.', 'TOPLANTI CUMA 15.00’E ERTELENDİ', 'Toplantı cuma 15.00’e kaydırıldı.', 'Toplantıyı cuma 15.00’e çektik.', 'Toplantı cuma 15.00’e alındı.', 'toplanti cuma 15.00e tasindi', 'Cuma 15.00’te yapıyoruz.', 'Saat değişti, cuma 15.00 oldu.']) assert.deepEqual(durum(DAVET, x), yeni(CUMA, 900), x);
  assert.deepEqual(durum(DAVET, 'Toplantıyı 14.00’ten 15.30’a aldık.'), yeni(YARIN.day, 930));
  // Yalnız gün değiştiyse eski saat yeni güne taşınmaz.
  for (const x of ['Toplantıyı cumaya aldık.', 'Toplantı cumaya ertelendi.', 'Toplantı cumaya kaldı.']) assert.deepEqual(durum(DAVET, x), belirsiz({ day: CUMA, start: null, end: null }), x);
  for (const x of ['Kartı 16.00’da aldım.', 'Fotoğrafları 16.00’da çektim.', 'Raporu cumaya erteledik.', 'Testi 16.00’da yapacağız.', 'Testi yapmıyoruz.', 'Toplantıda değişiklik yapmıyoruz.']) assert.deepEqual(durum(DAVET, x), SURE, x);
  for (const x of ['@ben yarın 14.00’te toplantı var, cuma 10.00’da test yapacağız.', '@ben cuma 10.00’da test var, yarın 14.00’te toplantı var.', '@ben yarın 14.00’te toplantı var, 12.47 çıkan değeri konuşacağız.', '@ben yarın 14.00’te toplantı var, raporu 17.00’ye kadar gönderin.']) assert.deepEqual(durum(x), SURE, x);
});
/** Mesajın toplantı için söyledikleri. “-” toplantıyla ilgisi yok demektir. */
const yargi = (x: string) => verdictsIn(fold(x)).join() || '-';
test('toplantının ne zamana alındığı, kimin aldığı ve nedeni kararı saklamaz', () => {
  const yalin = ['5 Ocak 17.00–17.30', '5 Ocak 17.00-17.30', '17:00 – 17:30', '17.00 ile 17.30 arası', '5 Ocak Salı saat 17.00', '5 Ocak tarihinde', '05.01.2027 17.00', '5/1/2027', 'Ayın 5’inde', 'Yarın öğleden sonra', 'Yarın 17.00 gibi', 'Ertesi gün', 'Bir sonraki hafta', 'Saat beş buçuk', 'Mesai bitiminde', 'Yarın sabah ilk iş'];
  const yonlu = ['6 Ocak’a', '6 Ocak Çarşamba 15.00’e', 'ayın 6’sına', 'öğleden sonraya', 'akşamüstüne', 'bir saat ileri', 'yarım saat öne', 'önümüzdeki haftaya', 'ertesi güne', 'başka bir güne', 'daha geç bir saate', 'şubata', 'ay sonuna', 'yılbaşından sonraya', '17.00-17.30 arasına', '17.00’den 18.00’e', 'saat beşe'];
  for (const [fiil, zamanlar, sonuc] of [['kesinleşti', yalin, 'firm'], ['yapılacak', yalin, 'again'], ['yapılmayacak', yalin, 'off'], ['alındı', yonlu, 'moved'], ['ertelendi', [...yonlu, 'bir saat', '15 dakika', 'iki gün', 'bir haftalığına', 'süresiz olarak'], 'moved']] as const) {
    for (const x of zamanlar) for (const bas of ['', 'Toplantı ']) assert.equal(yargi(`${bas}${x} ${fiil}.`), sonuc, `${bas}${x} ${fiil}`);
  }
  for (const [sonuc, ...cumleler] of [
    ['moved', 'Müşteri talebi üzerine cumaya alındı.', 'Hava muhalefeti nedeniyle ertelendi.', 'Selin’in isteğiyle cumaya aldık.', 'Araç gelmediği için yarına kaldı.', 'Müşteri cumaya erteledi.', 'VELİ YARINA ALDI.', 'Mecburen cumaya aldik.', 'Toplantı müşterinin talebiyle ertelendi.', 'Toplantıyı Selin cumaya aldı.', 'Toplantının saati değişti.', 'Toplantı saati 15.00 olarak değişti.', 'Toplantıyı haftaya bıraktık.', 'Toplantı haftaya sarktı.', 'Cumaya attık.'],
    ['off', 'Müşteri iptal etti.', 'Toplantıyı müşteri iptal etti.', 'Hava muhalefeti nedeniyle iptal.', 'Araç gelmediği için yapmıyoruz.', 'Mecburen iptal ettik.', 'Haftalık toplantı iptal edildi.', 'Toplantı olmayacak.', 'Yarın görüşmüyoruz.'],
    ['open', 'Toplantının saati kesin değil.', 'Saat daha belli değil.', '6 Ocak kesin değil.', 'Toplantının günü belirsiz.'],
    ['firm', 'Müşteri ile 15.00’e anlaştık.', 'Nihayet kesinleşti.', 'Toplantının tarihi netleşti.'], ['again', 'Toplantı Selin’in ofisinde yapılacak.', 'Toplantı planlandığı gibi yapılacak.'],
  ] as const) for (const x of cumleler) assert.equal(yargi(x), sonuc, x);
});
test('başka bir işin, yerin ya da sürenin değişmesi toplantıyı değiştirmez', () => {
  for (const x of [
    'Sevkiyat 15.00’e alındı.', 'Testin saati 15.00’e alındı.', 'Rapor cumaya ertelendi.', 'Müşteri ziyareti iptal edildi.', 'Müşteri siparişi iptal etti.', 'Siparişi iptal ettik.', 'Toplantı için hazırlanan rapor ertelendi.', 'Toplantı öncesi kontrol cumaya alındı.', 'Toplantı notları kesinleşti.', 'Toplantıda sunulacak grafik yarına kaldı.', 'Selin raporu cumaya aldı.', '#431 ertelendi.', 'v3.8 cumaya ertelendi.', 'Yarın tekrar test yapacağız.', 'MONTAJ YAPILACAK.',
    'Toplantı Oda 2’ye alındı.', 'Toplantıyı Teams’e aldık.', 'Toplantı odası değişti.', 'Toplantıya onu da aldık.', 'Cumaya bilet aldım.', 'Cumaya kadar süre aldık.', 'Daveti az önce aldım.', 'Toplantıya 10 dakika kaldı.', 'Son 5 dakika kaldı.', 'Toplantıya az kaldı.',
  ]) assert.equal(yargi(x), '-', x);
});
test('kesinleşen toplantı yeni saatine geçer: oda, tarih ve saat aralığı aynı cümlede', () => {
  const ILK = ['@ben 5 Ocak 14.00’te toplantı yapalım mı?', 'U03: 14.00’te dışarıdayım, 15.30’a alsak?', '5 Ocak Salı saat 15.30-16.00 kesinleşti.'], yeni = (start: number, end: number | null) => ['meeting', 'sure', null, { day: '2027-01-05', start, end }];
  assert.deepEqual(durum(...ILK), yeni(930, 960));
  for (const x of ['Oda dolu, 5 Ocak 17.00–17.30 kesinleşti.', 'Oda doluymuş, 17.00-17.30 kesinleşti.', 'ODA DOLU, 5 OCAK 17.00–17.30 KESİNLEŞTİ.', 'Toplantı 17.00-17.30 arasına alındı.', 'Müşterinin isteğiyle 17.00–17.30’a aldık.']) assert.deepEqual(durum(...ILK, x), yeni(1020, 1050), x);
  for (const x of ['Oda 2’ye alındı.', 'Sevkiyat 17.00’ye alındı.', 'Toplantıya 10 dakika kaldı.']) assert.deepEqual(durum(...ILK, x), yeni(930, 960), x);
});
test('gün ile saat ayrı yazılınca birleşir, reddedilen ve seçenek olan zaman alınmaz', () => {
  for (const x of ['@ben yarın toplantı 14.00’te, kesin.', '@ben yarın toplantı var, saat 14.00.', '@ben yarın toplantı var. 14.00’te Oda 2’de.', '@ben bugün değil yarın 14.00’te toplantı var.', '@ben yarın 13.00’te değil 14.00’te toplantı var.', '@ben yarın 14’te toplantı var.', '@ben 23.12 14.00’te toplantı var.', '@ben 23/12 saat 14.00’te toplantı var.', '@ben çarşamba, 23 Aralık 14.00’te toplantı var.']) assert.deepEqual(durum(x), SURE, x);
  const saat = (x: string) => whens(x, SALI).map((w) => [w.day, w.start]);
  assert.deepEqual([saat('Raporu 15.12’de yazdık'), saat('Toplantı 15.10’da'), saat('10.10 14.00 toplantı'), saat('24/7 destek'), saat('24/12’ye kadar'), saat('pazar araştırması'), saat('pazar toplantı var')], [[['2026-12-15', null]], [[null, 910]], [['2026-10-10', 840]], [], [['2026-12-24', null]], [], [['2026-12-27', null]]]);
  // Gün adı yanındaki tarihi açıklar: “15 Ocak Cuma” bu haftanın cuması değildir.
  for (const x of ['15 Ocak Cuma 14.00’te', 'cuma, 15 Ocak saat 14.00’te', '15.01 Cuma 14.00’te', '15 OCAK 2027 CUMA GÜNÜ 14.00’TE', '15.01.2027 günü 14.00’te']) assert.deepEqual(durum(`@ben ${x} toplantı var.`), ['meeting', 'sure', null, { day: '2027-01-15', start: 840, end: null }], x);
  // Reddedilen saatin günü de, ertelenmesi istenmeyen gün de alınmaz.
  for (const x of ['@ben cuma 10.00 değil, yarın 14.00’te toplantı var.', '@ben cuma 10.00 olmaz, yarın 14.00’te toplantı var.', '@ben cuma olmaz, yarın 14.00’te toplantı var.', '@ben cumaya kalmasın, yarın 14.00’te toplantı var.', '@ben CUMAYA BIRAKMAYALIM, YARIN 14.00’TE TOPLANTI VAR.']) assert.deepEqual(durum(x), SURE, x);
  // Reddedilen zaman, ret sözüyle birlikte başlıktan da çıkar.
  for (const x of ['@ben cuma değil, yarın 14.00’te batarya toplantısı var.', '@ben batarya toplantısı var, cuma 10.00 değil yarın 14.00’te.', '@ben cumaya kalmasın, yarın 14.00’te batarya toplantısı var.']) assert.equal(konus(x)[0]!.title, 'Batarya toplantısı var', x);
  assert.deepEqual([saat('Raporu cumaya dek gönderin'), whens('Raporu cumaya dek gönderin', SALI)[0]!.until, whens('Raporu yarın akşamına kadar gönderin', SALI)[0]!.until], [[['2026-12-25', null]], true, true]);
  // “… sonra”, “… ya da …” ve “… ve …” kararlaştırılmış tek bir saat değildir.
  for (const x of ['@ben yarın 14.00’ten sonra toplantı var.', '@ben yarın 14.00 ya da 15.00’te toplantı var.', '@ben yarın ve cuma 14.00’te toplantı var.', '@ben yarın ya da cuma 14.00’te toplantı var.', '@ben yarın 14.00 olmazsa cuma 10.00’da toplantı var.', '@ben uygunsanız yarın 14.00’te toplantı yapacağız.', '@ben yarın 14.00’te toplantı varsa haber ver.']) assert.deepEqual(durum(x)?.slice(0, 3), ['note', 'unsure', 'Saat belirsiz'], x);
  // İptalin ardından gelen yeni zaman aynı cümlede de geçerlidir.
  assert.deepEqual([durum(DAVET, 'Toplantı iptal, cuma 15.00’te yapacağız.'), durum(DAVET, 'Hava kötüyse, toplantı iptal.'), durum(DAVET, 'Toplantı iptal, değil mi?'), durum(DAVET, 'Toplantı iptal oldu gelmeyin')], [['meeting', 'sure', null, { day: '2026-12-25', start: 900, end: null }], SURE, SURE, IPTAL]);
});
test('başka bir günün toplantısı için söylenen, bu toplantıyı değiştirmez', () => {
  for (const x of ['@ben cuma toplantı yok, yarın 14.00’te toplantı var.', '@ben yarın 14.00’te toplantı var, cuma toplantı yok.', '@ben cuma günkü toplantı iptal oldu. Yarın 14.00’te toplantı var.', '@ben bugünkü toplantı iptal, yarın 14.00’te toplantı var.', '@ben haftaya toplantı yok ama yarın 14.00’te toplantı var.', '@ben toplantı yarın 14.00’te kesinleşti, cuma toplantı yok.', '@ben YARIN 14.00’TE TOPLANTI VAR, PERŞEMBE GÜNKÜ KESİN DEĞİL.']) assert.deepEqual(durum(x), SURE, x);
  for (const x of ['Cuma toplantı yok.', 'Cuma günkü toplantı iptal edildi.', 'Haftaya toplantı yok.', 'Gelecek hafta toplantı yapmıyoruz.', 'Dünkü toplantı iptal olmuştu.', 'CUMA TOPLANTISI KESİN DEĞİL.', 'Persembe toplanti yapmiyoruz.']) assert.deepEqual(durum(DAVET, x), SURE, x);
  // Toplantıyı gününden tanıtan söz de başka toplantıyı gösterir, yeni zamanı değildir.
  for (const x of ['Cuma toplantısı 15.00’e alındı.', 'Cuma günkü toplantıyı 15.00’e aldık.', 'Cumaki toplantı 15.00’e ertelendi.', 'Cuma toplantısı pazartesiye ertelendi.', 'Cuma toplantısı 15.00’te kesinleşti.', 'CUMA TOPLANTISINI 15.00’TE YAPACAĞIZ.', 'Cuma eğitimi 15.00’e alındı.']) assert.deepEqual(durum(DAVET, x), SURE, x);
  assert.deepEqual(durum('@ben yarın 14.00’te toplantı yapalım mı?', 'Cuma toplantısı 15.00’e alındı.'), ['note', 'unsure', 'Saat belirsiz', YARIN]);
  for (const x of ['Yarınki toplantı 15.00’e alındı.', 'Çarşamba toplantısını 15.00’te yapacağız.']) assert.deepEqual(durum(DAVET, x), ['meeting', 'sure', null, { ...YARIN, start: 900 }], x);
  assert.deepEqual(durum(DAVET, 'Cuma 10.00’a alalım mı?', 'Cuma toplantısı 11.00’e alındı.'), ['meeting', 'sure', null, { day: '2026-12-25', start: 660, end: null }]);
  for (const x of [['@ben cuma 14.00 toplantısı yarına alındı.'], ['@ben cuma toplantısı yarına alındı.'], ['@ben cuma 14.00’te toplantı var.', 'Cuma 14.00 toplantısı yarına alındı.']]) assert.deepEqual(durum(...x), ['note', 'unsure', 'Saat belirsiz', { day: YARIN.day, start: null, end: null }], x.join(' / '));
  // Kendi günü yazan, günü hiç yazmayan ve kararın verildiği günü yazan iptal bu toplantınındır.
  for (const x of ['Yarınki toplantı iptal.', 'Yarın toplantı yok.', 'Toplantı bugün iptal edildi.', 'Bugün toplantı iptal oldu.', 'Bugün iptal ettik.', 'Bu hafta toplantı yok.', 'Yarın ve cuma toplantı yok.', 'Çarşamba toplantısı iptal.', 'Toplantı iptal.']) assert.deepEqual(durum(DAVET, x), IPTAL, x);
  // Konuşmada daha önce geçen gün, bu toplantı için önerilmiş bir gündür.
  assert.deepEqual(durum(DAVET, 'Cuma 10.00’a alalım mı?', 'Cuma toplantısı iptal.'), IPTAL);
  // Yeni gün yazınca eskisinin saati geçerli kalmaz.
  for (const x of ['Toplantı yarın olmayacak, cuma yapacağız.', 'Toplantı iptal, cuma yapacağız.', 'Toplantı cumaya ertelendi.']) assert.deepEqual(durum(DAVET, x), ['note', 'unsure', 'Saat belirsiz', { day: '2026-12-25', start: null, end: null }], x);
  assert.deepEqual(['@ben cuma toplantı yok, yarın 14.00’te batarya toplantısı var.', '@ben yarın 14.00’te batarya toplantısı var, cuma toplantı yok.'].map((x) => konus(x)[0]!.title), ['Batarya toplantısı var', 'Batarya toplantısı var']);
});
test('“cuma toplantısı” başlıkta bütün kalır, taşınan toplantı eski gününde yeni saatini alır', () => {
  for (const [x, title] of [
    ['cuma toplantısı 14.00’te, konum B blok.', 'Cuma toplantısı, konum B blok'], ['CUMA TOPLANTISI 14.00’E ALINDI', 'CUMA TOPLANTISI ALINDI'], ['cuma toplantisi 14.00te', 'Cuma toplantisi'], ['24 Aralık toplantısı 14.00’te yapılacak.', '24 Aralık toplantısı yapılacak'], ['24.12 toplantısı 14.00’te yapılacak.', '24.12 toplantısı yapılacak'], ['cuma toplantısının saati 15.00 oldu.', 'Cuma toplantısının saati oldu'],
    ['batarya için cuma toplantısı 14.00’te.', 'Batarya için cuma toplantısı'], ['yarın 14.00 toplantısı iptal.', '14.00 toplantısı iptal'], ['yarınki 14:00 toplantısı var.', '14:00 toplantısı var'],
    // Adın parçası olmayan gün çıkar.
    ['cuma 14.00’te batarya toplantısı var.', 'Batarya toplantısı var'], ['cuma günü toplantı 14.00’te.', 'Toplantı'], ['cuma günkü toplantı 14.00’te.', 'Toplantı'], ['.NET güncellemesi için yarın 14.00’te toplantı var.', '.NET güncellemesi için toplantı var'],
  ] as const) assert.equal(konus(`@ben ${x}`)[0]!.title, title, x);
  for (const x of ['yarınki 14.00 toplantısı 15.00’e alındı.', 'yarın 14.00’teki toplantıyı 15.00’e aldık.', 'YARIN 14.00 TOPLANTISI 15.00’E ERTELENDİ', 'yarın 14.00 toplantısı 15.00’te yapılacak, saat değişti.']) assert.deepEqual(durum(`@ben ${x}`), ['meeting', 'sure', null, { day: YARIN.day, start: 900, end: null }], x);
});
test('çözüldü denen sorun yeniden çıkarsa konu açıktır; soruyla biten yanıt da işi bitirir', () => {
  const son = (...x: string[]) => konus(...x).at(-1)!.state;
  assert.deepEqual([son('Kablo sorunu var.', 'Kablo sorunu çözüldü.'), son('Kablo sorunu var.', 'Kablo sorunu çözüldü.', 'Sorun yine çıktı.'), son('Kablo sorunu çözüldü sanmıştık ama hâlâ var.'), son('Sorun yine çıktı.', 'Kabloyu değiştirdik, çözüldü.')], ['done', 'open', 'open', 'done']);
  assert.deepEqual([son('@ben raporu gönderir misin?', 'U01: Gönderdim, ulaştı mı?'), son('@ben raporu gönderir misin?', 'U01: Göndersem olur mu?'), son('@ben hatayı düzeltir misin?', 'U01: Çözüldü.')], ['done', 'open', 'done']);
  // “Gerek yok” yalnız kendi cümlesini bağlar.
  assert.equal(konus('@ben toplantıya gerek yok, raporu gönderir misin?')[0]!.kind, 'task');
});
test('sıra sayısındaki nokta konunun adını kesmez', () => {
  for (const [x, title] of [
    ['Batarya testinin 2. Fazı bitti. Rapor yarın.', 'Batarya testinin 2. Fazı bitti'], ['Ölçüm için 3. Kart hazır, bekliyoruz.', 'Ölçüm için 3. Kart hazır, bekliyoruz'], ['Konuyu Dr. Aylin inceledi. Sonuç iyi.', 'Konuyu Dr. Aylin inceledi'],
    ['Akım sınırı 40 A. Testi yarın yaparız.', 'Akım sınırı 40 A'], ['Sürüm 2.4 hazır. Yükleyebilirsiniz.', 'Sürüm 2.4 hazır'],
  ] as const) assert.equal(konus(x)[0]!.title, title, x);
});
test('model, mesajda istenmeyen işi “yap” diye adlandıramaz ve iş sayamaz', () => {
  const birlesen = (text: string, ad: string) => {
    const posts = [mesaj('a', text)], satir = (tur: string, ad: string) => ({ tur, ad, ozet: 'Rapor hakkında.', durum: 'acik', bana: true, yanit: false, gun: null, saat: null, bitis: null, yer: null, kaynak: [1] });
    return mergeTopic({ baslik: null, isler: [satir('bilgi', 'Rapor durumu'), satir('gorev', ad)] }, posts, readTopic(posts, soru), { ...soru, place: 'saha', purpose: null, heads: [] })!.reading.actions.filter((a) => a.kind === 'task').map((a) => a.title);
  };
  assert.deepEqual(birlesen('@ben raporu göndermeyin, taslağı bana iletir misin?', 'Raporu gönder'), ['Raporu göndermeyin, taslağı bana iletir misin?']);
  assert.deepEqual([birlesen('@ben raporu göndermeyin.', 'Raporu gönder'), birlesen('@ben rapor eksik kaldı.', 'Raporu tamamla')], [[], ['Raporu tamamla']]);
});
test('çok uzun ilk mesaj yanıtları modelden saklamaz, soru yine sınırda kalır', () => {
  const uzun = (id: string, boy: number, dk?: number) => mesaj(id, 'ölçüm 1 2 3 '.repeat(2000).slice(0, boy), dk), giden = (posts: Post[]) => partOf(posts, readTopic(posts, soru));
  const yanitlar = Array.from({ length: 12 }, (_, i) => mesaj(`y${i + 1}`, `Yanıt ${i + 1}: değerlere baktım.`, 605 + i * 5));
  for (const boy of [500, 8000, 20_000]) assert.equal(giden([uzun('a', boy), ...yanitlar]).length, 13, `${boy} harflik ilk mesaj`);
  // Hepsi uzunsa ana mesaj ile sığan son mesajlar gider.
  const son = giden([uzun('a', 20_000), ...yanitlar.map((p, i) => uzun(p.id, 20_000, 605 + i * 5))]);
  assert.deepEqual(son.map((p) => p.id), ['a', 'y10', 'y11', 'y12']);
  assert.ok(topicQuestion(son, { ...soru, place: 'motor-test', purpose: null, heads: [] }).user.length < 7000);
});
