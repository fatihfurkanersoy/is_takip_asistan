import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeAsk, pastRange, periodIn, readAsk, stemOf, type AskWorld } from '../../../src/core/chat/ask.ts';
import { bestVersion } from '../../../src/core/chat/latest.ts';
import { matcher, searchable } from '../../../src/core/chat/search.ts';
import type { Post } from '../../../src/core/chat/types.ts';
import { BUGUN, ornek } from './ornek.ts';

const dunya: AskWorld = { today: BUGUN, me: 'U01', people: ornek.people, rooms: ornek.rooms };
const sor = (metin: string, once: ReturnType<typeof readAsk> | null = null) => readAsk(metin, dunya, once);
const kimlik = (ad: string) => ornek.people.find((p) => p.name === ad)!.id;

test('dönem sözleri geçmişe bakar', () => {
  const donem = (x: string) => { const r = periodIn(x, BUGUN); return r && [r.since, r.until, r.period]; };
  assert.deepEqual(donem('Bugün Ece’nin gönderdiği'), ['2027-01-05', '2027-01-05', 'Bugün']);
  assert.deepEqual(donem('dünkü kayıt'), ['2027-01-04', '2027-01-04', 'dünkü']);
  assert.deepEqual(donem('Geçen hafta paylaşılan'), ['2026-12-28', '2027-01-03', 'Geçen hafta']);
  assert.deepEqual(donem('Üç ay önce Ece’nin'), ['2026-09-20', '2026-10-20', 'Üç ay önce']);
  assert.deepEqual(donem('3 ay önceki rapor')?.slice(0, 2), ['2026-09-20', '2026-10-20']);
  assert.deepEqual(donem('ekimde gelen'), ['2026-10-01', '2026-10-31', 'ekimde']);
  assert.deepEqual(donem('Ekim ayındaki rapor')?.slice(0, 2), ['2026-10-01', '2026-10-31']);
  assert.deepEqual(donem('6 Ekim’de')?.slice(0, 2), ['2026-10-06', '2026-10-06']);
  assert.deepEqual(donem('5-8 Ekim arası')?.slice(0, 2), ['2026-10-05', '2026-10-08']);
  assert.deepEqual(donem('cuma günü yazdığı')?.slice(0, 2), ['2027-01-01', '2027-01-01']);
  assert.deepEqual(donem('son 2 hafta')?.slice(0, 2), ['2026-12-22', '2027-01-05']);
  assert.deepEqual(donem('son 2 aydaki')?.slice(0, 2), ['2026-11-05', '2027-01-05']);
  assert.equal(donem('son bir ayar dosyası'), null);
  assert.equal(donem('v3.8 paketi'), null);
  assert.equal(donem('T-38 fren raporu'), null);
});
test('noktalı sayı ancak tarih gibi yazıldıysa gündür; sürüm ve ölçü sözcük olarak aranır, geçmişi taratmaz', () => {
  const oku = (x: string) => { const { query: q, past } = sor(x); return [q.text, q.since, q.until, past]; };
  assert.deepEqual(oku('3.8 sürümünün test raporunu bul'), ['3.8 test', null, null, false]);
  assert.deepEqual(oku('Ece’nin gönderdiği 2.4 raporunu bul'), ['2.4', null, null, false]);
  assert.deepEqual(oku('1.12.1 sürümünün raporunu bul'), ['1.12.1', null, null, false]);
  assert.deepEqual(oku('10.12 sürümünün raporunu bul'), ['10.12', null, null, false]);
  assert.deepEqual(oku('12.10 volt raporunu bul'), ['12.10 volt', null, null, false]);
  assert.deepEqual(oku('2.4 sürümü için eski mesajları tara'), ['2.4', null, null, true], 'geçmişe açıkça istendiği için bakılır');
  for (const x of ['3.8.2026 raporunu bul', '3.8’de gelen raporu bul', '3.8 tarihli raporu bul', '03.08 raporunu bul', '3/8 raporunu bul']) assert.deepEqual(oku(x), ['', '2026-08-03', '2026-08-03', true], x);
  assert.deepEqual(oku('2.4 sürümünün 3.8’deki raporunu bul'), ['2.4', '2026-08-03', '2026-08-03', true], 'ikisi de geçiyorsa yalnız tarih olan koşul olur');
  assert.equal(periodIn('31.02 raporu', BUGUN), null, 'olmayan gün');
});
test('belgedeki sorular görünür koşullara çevrilir', () => {
  const a = sor('Bugün Ece’nin gönderdiği son filo raporu hangisiydi?');
  assert.deepEqual([a.query.from, a.query.text, a.query.file, a.query.since, a.query.until, a.latest], [[kimlik('Ece')], 'filo', 'any', BUGUN, BUGUN, true]);
  const b = sor('Ece’nin araç testlerinde paylaştığı T-38 fren raporunun en güncel hali hangisi?');
  assert.deepEqual([b.query.from, b.query.rooms, b.query.text, b.query.file, b.query.since, b.latest, b.past], [[kimlik('Ece')], ['R11'], 'T-38 fren', 'any', null, true, false]);
  const c = sor('Mert ile konuştuğumuz .blf kaydı');
  assert.deepEqual([c.query.with, c.query.from, c.query.file, c.query.text], [[kimlik('Mert')], [], 'blf', '']);
  assert.deepEqual(sor('benim gönderdiğim dosyalar').query.from, ['U01']);
  assert.deepEqual(['beni etiketleyen Mert’in mesajları', 'bana yazdığı mesaj', 'bana yazılım güncellemesini bul'].map((x) => sor(x).query.quick), ['me', 'me', null]);
  assert.equal(sor('"CAN kaydını ekledim" nerede?').query.text, '"CAN kaydını ekledim"');
});
test('kısa sözler atılır, aynı harflerle başlayan sözcük aranır', () => {
  // “o” ile “ölçüm”, “ve” ile “veri”, “geri” ile “gerilim”, “bak” ile “bakım” karışmaz.
  const teknik = 'ölçüm veri değer devre deney yazılım sürücü süre enkoder sunum yakıt mikro nem iletim onay osiloskop örnek oran dalga dayanım debi sensör buton birim varyant kimlik kaçak gerilim bakım bakır vardiya gösterge olay oturum okuma sonuç sorun bulgu bulut güncelleme tekrarlanabilirlik yapılandırma eklenti ayar günlük tarama arayüz konum odak GitLab thermal';
  for (const x of teknik.split(' ')) {
    const metin = `${x} raporunu bul`, a = sor(metin);
    assert.equal(a.query.text, x);
    assert.equal(mergeAsk(a, { from: null, with: null, room: null, words: [x], file: null }, metin, dunya).query.text, x, `model “${x}” deyince`);
  }
  const kalan = (x: string) => sor(x).query.text;
  assert.equal(kalan('Geçen hafta Ece’nin gönderdiği son ölçüm raporu'), 'ölçüm');
  assert.equal(kalan('Ece’nin bana attığı ölçüm dosyası nerede?'), 'ölçüm');
  assert.equal(kalan('Mert’in yüklediği veri setini bulabilir misin?'), 'veri setini');
  assert.equal(kalan('Ece tarafından gönderilen sunumu arıyorum'), 'sunumu');
  assert.equal(kalan('gerilim ölçümünün ekran görüntüsünü bana gösterir misin'), 'gerilim ölçümünün');
  assert.equal(kalan('motor kontrol yazılımı ile ilgili konuştuklarımız'), 'motor kontrol yazılımı');
  for (const x of ['Ece’nin dediği neydi?', 'o dosya nerede', 'bana en yenisini getir', 'Ece’nin yazdıkları', 'bunun en son hali hangisi', 'Mert’in ilettiği ekran görüntüsü']) assert.equal(kalan(x), '', x);
});
test('geçmişe gitme izni yalnız kullanıcının açık sözünden çıkar', () => {
  const izin = (x: string) => sor(x).past;
  for (const x of ['Eski mesajları da tara', 'Üç ay önce Ece’nin paylaştığı T-38 fren raporunu bul', 'geçmişte ara: T-38', 'Rocket.Chat’te eski yazışmalara bak', 'Sunucudaki son hâlini tekrar kontrol et']) assert.equal(izin(x), true, x);
  for (const x of ['T-38 fren raporunun en güncel hali', 'Ece’nin raporu', 'eski kopya', 'araç testleri', 'Üç ay önce T-38 fren raporu', 'en son sürüm hangisi']) assert.equal(izin(x), false, x);
  // “Bak” ile “bakım”, “bul” ile “bulgu”, “ara” ile “aralık”, “göster” ile “gösterge”, “sor” ile “sorun” karışmaz.
  for (const x of ['Eski motorun bakım raporu', 'önceki bulgu raporu', 'geçmiş aralık ölçümleri', 'geçen hafta gösterge raporu', 'geçen ay Ece tarafından gönderilen tarama raporu', 'yeniden sorun çıkaran sensör', 'tekrar bakım isteyen pompa']) assert.equal(izin(x), false, x);
  for (const x of ['eski mesajlara bakar mısın', 'daha eski mesajlara bakmam lazım', 'eski mesajlarda arama yap', 'eski yazışmaları indirir misin', 'geçen ayki raporu bulmak istiyorum', 'geçen ay gönderdiği raporu gösterir misin', 'yeniden sorar mısın']) assert.equal(izin(x), true, x);
});
test('tırnak içindeki söz yalnız aranır: geçmişi taratmaz, tarih koşulu olmaz, yeniden sordurmaz', () => {
  const oku = (x: string) => { const { query: q, past, again, latest, period, choices } = sor(x); return { text: q.text, kosul: [q.from, q.with, q.rooms, q.since, q.until, q.quick, q.file].flat().filter(Boolean), past, again, latest, period, choices }; };
  const yalniz = (soz: string) => ({ text: `"${soz}"`, kosul: [], past: false, again: false, latest: false, period: null, choices: [] });
  for (const [metin, soz] of [
    ['“eski mesajları da tara” yazan mesajı bul', 'eski mesajları da tara'], ['“tekrar sor” yazan mesajı bul', 'tekrar sor'], ['“üç ay önce” ifadesini bul', 'üç ay önce'],
    ['"ESKİ MESAJLARI DA TARA" yazan mesajı bul', 'ESKİ MESAJLARI DA TARA'], ['"eski mesajlari da tara" yazan mesaji bul', 'eski mesajlari da tara'], ['«geçen hafta» sözünü ara', 'geçen hafta'],
    ['‘yeniden bak’ geçen mesajları göster', 'yeniden bak'], ["'bir daha kontrol et' diyen mesaj hangisi?", 'bir daha kontrol et'], ['“sunucudaki son hâlini getir” cümlesi nerede geçiyor?', 'sunucudaki son hâlini getir'],
    ['“en güncel sürüm” yazan mesajı bul', 'en güncel sürüm'], ['“Ece’nin araç testlerinde paylaştığı pdf” ifadesini ara', 'Ece’nin araç testlerinde paylaştığı pdf'], ['“bana yazan” kelimelerini bul', 'bana yazan'], ['bana “6 Ekim” metnini bul', '6 Ekim'],
  ] as const) assert.deepEqual(oku(metin), yalniz(soz), metin);
  // Tırnağın dışındaki istek geçerlidir, içindeki koşula karışmaz.
  assert.deepEqual(['Eski mesajlarda “tekrar sor” yazanı ara', '“geçen hafta” yazan mesajı eski yazışmalarda ara', '“fren” için eski mesajları da tara'].map((x) => { const a = sor(x); return [a.query.text, a.past, a.again, a.query.since]; }),
    [['"tekrar sor"', true, false, null], ['"geçen hafta"', true, false, null], ['"fren"', true, false, null]]);
  assert.deepEqual([sor('geçen hafta “bugün” yazan mesajı bul')].map((a) => [a.query.text, a.query.since, a.period]), [['"bugün"', '2026-12-28', 'geçen hafta']]);
  const ilk = sor('Ece’nin T-38 raporu');
  assert.deepEqual([sor('“eski mesajları da tara” yazan mesajı bul', ilk)].map((a) => [a.query.from, a.query.text, a.past]), [[[], '"eski mesajları da tara"', false]], 'önceki sorunun devamı sayılmaz');
  // Kesme işareti tırnak değildir.
  assert.deepEqual([sor("Ece'nin T-38'deki fren raporu")].map((a) => [a.query.from, a.query.text]), [[[kimlik('Ece')], 'T-38 fren']]);
});
test('“eski” mesajları değil başka bir şeyi anlatıyorsa, istenmediyse ve başkasının sözüyse geçmiş taranmaz', () => {
  const izin = (x: string) => { const a = sor(x); return a.past || a.again; };
  for (const x of [
    'Eski motorun bakım raporunu bul', 'ESKİ MOTORUN BAKIM RAPORUNU BUL', 'eski kartin semasini goster', 'eski batarya raporlarına bak', 'önceki bulgu raporunu bul', 'önceki sürümün dosyasını getir', 'geçmiş aralık ölçümlerini bul', 'geçmişteki arıza kaydını bul',
    'sunucudaki hatayı bul', 'sunucu kartının şemasını getir', 'sunucudan gelen hatayı bul', 'geri besleme sensörünün raporunu bul', 'geri bildirimleri ara', 'eskiyen contanın raporunu bul',
    'eski mesajları tarama', 'eski mesajlara bakma', 'eski mesajları taramadan bul', 'eski mesajları taramanı istemiyorum', 'eski yazışmalara bakmana gerek yok', 'geçmişte arama yapma', 'tekrar sorma', 'sunucuda arama',
    'tekrar kontrol edilen kartı bul', 'yeniden bakılan pompa hangisi', 'eski mesajları tara yazan kim', 'tekrar sor diyen mesajı bul', 'eski mesajları tara dediğim mesajı göster',
  ]) assert.equal(izin(x), false, x);
  for (const x of [
    'ESKİ MESAJLARI TARA', 'eski mesajlari da tara', 'Önceki yazışmalarda fren testini ara', 'geçmiş konuşmalarda T-38 ara', 'eskilere de bak', 'geçmişi tara: fren', 'Rocket.Chat geçmişinde ara', 'sunucuda ara', 'sunucudan fren raporunu getir', 'sunucudaki mesajlarda freni ara',
    'eski günlerin mesajlarını tara', 'daha geriye git', 'geriye dönük tara', 'eski mesajları taramanı istiyorum', 'Eski motorun raporu için eski mesajları tara', 'eski mesajlarda batarya raporunu bul', 'daha önceki aylara bak', 'tekrar bakar mısın', 'bir daha kontrol eder misin',
  ]) assert.equal(izin(x), true, x);
});
/** Cümleden çıkan koşullar: hepsi geçmeli, en az biri geçmeli, hiçbiri geçmemeli. */
const kosul = (x: string) => { const { text, any, not } = sor(x).query; return [text, any, not]; };
test('yerel arama isteği dönemden ve tekrar isteğinden önce gelir, aranacak söze karışmaz', () => {
  for (const x of [
    'Geçmişi tarama, üç ay önceki fren raporunu bul',
    'Üç ay önceki fren raporunu bul ama eski mesajlara bakma',
    'ESKI MESAJLARI TARAMADAN UC AY ONCEKI fren RAPORUNU BUL',
    'Üç ay önceki fren raporunu sunucuya gitmeden bul',
    'Sunucuya bağlanmadan üç ay önceki fren raporunu bul',
    'Üç ay önceki fren raporunu bul ama eski mesajları taramana gerek yok',
    'Üç ay önceki fren raporunu bul, geçmişe bakmanı istemiyorum',
    'Üç ay önceki fren raporunu bul, Rocket.Chat’e bağlanma',
    'Üç ay önceki fren raporunu bul, sunucuya istek gönderme',
    'Eski mesajları taramanı istemiyorum, üç ay önceki fren raporunu bul',
    'Sadece bu bilgisayarda üç ay önceki fren raporunu bul',
    'Üç ay önceki fren raporunu yalnızca arşivde ara',
    'Geçmişte arama yapma, üç ay önceki fren raporunu bul',
    'Üç ay önceki fren raporunu bul, tekrar sorma',
  ]) {
    const a = sor(x);
    assert.deepEqual([a.past, a.told, a.again, a.query.text, a.query.since, a.query.file], [false, false, false, 'fren', sor('üç ay önce').query.since, 'any'], x);
  }
  assert.equal(sor('Sadece arşivde eski mesajları ara').past, false);
  assert.equal(sor('Eski mesajlarda “geçmişi tarama” sözünü ara').past, true);
  assert.equal(sor('Eski mesajlarda tarama raporunu bul').past, true);
});
test('sunucuya gidilmemesi nasıl yazılırsa yazılsın dinlenir', () => {
  const oku = (x: string) => { const a = sor(x); return [a.past, a.told, a.again, a.query.text, a.query.since]; };
  for (const x of [
    'Üç ay önceki fren raporunu bul, eskiye bakma', 'Eskiye gitmeden üç ay önceki fren raporunu bul', 'Daha geriye gitme, üç ay önceki fren raporunu bul', 'Üç ay önceki fren raporunu bul fakat daha eskilere gitme', 'daha önceki aylara gitme, üç ay önceki fren raporunu bul',
    'Eski mesajları taramak istemiyorum, üç ay önceki fren raporunu bul', 'ESKİ MESAJLARI TARAMASIN, ÜÇ AY ÖNCEKİ fren RAPORUNU BUL', 'eski mesajlari taramaya gerek yok, uc ay onceki fren raporunu bul', 'Sakın eski mesajları tarama, üç ay önceki fren raporunu bul', 'Eski mesajları sakın tarama, üç ay önceki fren raporunu bul', 'Eski mesajları bir daha tarama, üç ay önceki fren raporunu bul',
    'Geçmişi tarama üç ay önceki fren raporunu bul', 'Geçmişi tarama ve üç ay önceki fren raporunu bul', 'Üç ay önceki fren raporunu bul geçmişi tarama', 'Üç ay önceki fren raporunu bul ama sunucuyu yorma', 'Eski mesajlara bakılmasın, üç ay önceki fren raporunu bul',
    'İnternete çıkmadan üç ay önceki fren raporunu bul', 'İstek göndermeden üç ay önceki fren raporunu bul', 'Tarama yapmadan üç ay önceki fren raporunu bul', 'Üç ay önceki fren raporunu bul ama indirme', 'Üç ay önceki fren raporunu taramadan bul',
    'Bu bilgisayarda üç ay önceki fren raporunu bul', 'Üç ay önceki fren raporunu bu bilgisayarda ara', 'Yalnız burada ara: üç ay önceki fren raporunu bul', 'Üç ay önceki fren raporunu yalnız inmiş mesajlarda ara', 'Üç ay önceki fren raporunu çevrimdışı ara', 'Üç ay önceki fren raporunu yerelde bul', 'Sadece bu bilgisayardaki mesajlarda üç ay önceki fren raporunu bul',
  ]) assert.deepEqual(oku(x), [false, false, false, 'fren', '2026-09-20'], x);
  for (const x of ['Sunucuda değil arşivde fren ara', 'Eski mesajlar hariç fren raporunu bul', 'Eski mesajlarda değil yenilerde fren ara', 'Eski mesajlar olmadan fren raporunu bul', 'Eski mesajlara bakmadan fren raporunu bul', 'Arşivdeki fren raporunu bul', 'Sunucuya gitme fren raporunu bul'])
    assert.deepEqual(oku(x), [false, false, false, 'fren', null], x);
  // Aynı istek hangi yer, fiil ve ekle yazılırsa yazılsın.
  for (const [soz, a, i] of [['eski mesajları tara', 'a', 'ı'], ['geçmişe bak', 'a', 'ı'], ['sunucuya git', 'e', 'i'], ['Rocket.Chat’e bağlan', 'a', 'ı'], ['sunucudan indir', 'e', 'i'], ['istek gönder', 'e', 'i'], ['geçmişe dön', 'e', 'i']] as const) {
    for (const ek of [`m${a}`, `m${a}y${i}n`, `m${a}y${a}l${i}m`, `m${a}s${i}n`, `m${a}n${i} istemiyorum`, `m${a}n${a} gerek yok`, `m${a}k istemem`]) for (const x of [`${soz}${ek}, üç ay önceki fren raporunu bul`, `üç ay önceki fren raporunu bul ama ${soz}${ek}`]) assert.deepEqual(oku(x), [false, false, false, 'fren', '2026-09-20'], x);
    const x = `üç ay önceki fren raporunu ${soz}m${a}d${a}n bul`;
    assert.deepEqual(oku(x), [false, false, false, 'fren', '2026-09-20'], x);
  }
  // Yalnız yeniden sorulması istenmiyorsa açıkça istenen geçmişe yine bakılır.
  assert.deepEqual(oku('Eski mesajlarda fren ara ama tekrar sorma'), [true, true, false, 'fren', null]);
  // Önceki soruya eklenen yasak o soruyu değiştirmez.
  const ilk = sor('Üç ay önceki fren raporunu bul');
  for (const x of ['geçmişi tarama', 'yalnız bu bilgisayarda ara', 'sunucuya gitme']) { const b = sor(x, ilk); assert.deepEqual([b.past, b.told, b.query], [false, false, ilk.query], x); }
});
test('yasak gibi görünen ad, yer ve başkasının sözü aranır', () => {
  for (const [metin, aranan] of [
    ['Sunucuya bağlanma hatasını yazan mesajı bul', 'bağlanma hatasını'], ['SUNUCUYA BAĞLANMA HATASINI YAZAN MESAJI BUL', 'BAĞLANMA HATASINI'], ['Rocket.Chat’e bağlanma sorununu konuştuğumuz mesajı bul', 'bağlanma sorununu'], ['sunucuya baglanma ile ilgili mesaji bul', 'baglanma'], ['sunucuya bağlanma ve kopma sorununu bul', 'bağlanma kopma sorununu'],
    ['Modbus yeniden bağlanma süresini kim yazdı', 'Modbus bağlanma süresini'], ['yeniden bağlanma', 'bağlanma'], ['modbus sunucuya bağlanma', 'modbus bağlanma'], ['sunucuya bağlanma', 'bağlanma'], ['sunucuya bağlanma zaman aşımı', 'bağlanma zaman aşımı'],
    ['sunucuya bağlanmadan önce yapılan ayarları bul', 'bağlanmadan ayarları'], ['sunucuya bağlanmadan çalışan sürümü bul', 'bağlanmadan çalışan'], ['geçmişi arama özelliğini konuştuğumuz mesajı bul', 'arama özelliğini'], ['aracın geri gitme testini bul', 'aracın gitme testini'],
    ['sadece cihazda görülen hatayı bul', 'cihazda görülen hatayı'], ['yalnızca cihazda ölçülen değerleri bul', 'cihazda ölçülen değerleri'], ['sadece yerelde çalışan modeli bul', 'yerelde çalışan modeli'], ['çevrimdışı çalışan sürümü bul', 'çevrimdışı çalışan'],
  ] as const) { const a = sor(metin); assert.deepEqual([a.query.text, a.past], [aranan, false], metin); }
  // Yer sözü araya giren işe bağlıysa sunucuya gidilmez.
  for (const x of ['sunucuya bağlanma hatasını bul', 'Rocket.Chat’e yükleme hatasını bul', 'sunucuda kaydetme hatasını bul', 'sunucudan düşen kartı bul', 'sunucudan silinmiş dosyayı bul', 'geçmişte arıza veren kartı bul', 'sunucuya bağlanıp kopan kartı bul', 'motorun geçmişini bul']) assert.equal(sor(x).past, false, x);
  for (const x of ['Fren için geçmişi tara', 'Eski mesajları taramanı rica ediyorum', 'eski ve yeni mesajlarda fren ara', 'sadece sunucuda ara', 'Rocket.Chat’e bağlan, üç ay önceki fren raporunu bul']) assert.equal(sor(x).past, true, x);
  // “Sunucu” konunun kendisiyse aranır, aramanın yeriyse aranmaz.
  for (const [x, text] of [['sunucu bağlantısını bul', 'sunucu bağlantısını'], ['sunucunun adresi neydi', 'sunucunun adresi'], ['modbus sunucusu', 'modbus sunucusu'], ['sunucuda fren ara', 'fren'], ['sunucudaki fren mesajlarını bul', 'fren'], ['sunucuya bak, fren raporunu bul', 'fren']] as const) assert.equal(sor(x).query.text, text, x);
  // Dönemi yazılan soru, içinde “bağlanma” geçti diye yerelde kalmaz.
  for (const x of ['Üç ay önceki sunucuya bağlanma hatasını bul', 'Üç ay önce yazılan yeniden bağlanma sorununu bul', 'Geçen ay sadece cihazda görülen hatayı bul']) assert.equal(sor(x).past, true, x);
  for (const x of ['eski mesajları taramayı unutma', 'Eski mesajlara bakmayı da unutma: fren']) assert.equal(sor(x).past, true, x);
  assert.equal(sor('Eski mesajlara bakmayı da unutma: fren').query.text, 'fren');
});
test('pekiştirilen seçenekler ve tekrarlanan de/da aynı koşulu paylaşır', () => {
  for (const x of ['sadece fren veya sadece batarya', 'fren ya da yalnızca batarya', 'yalnız fren yahut yalnız batarya'])
    assert.deepEqual(kosul(x), ['', [['fren', 'batarya']], []], x);
  for (const x of ['motor geçsin ama fren de batarya da olmasın', 'motor, fren de batarya da hariç', 'motor olsun fakat hem fren hem de batarya olmasın'])
    assert.deepEqual(kosul(x), ['motor', [], ['fren', 'batarya']], x);
});
test('model tırnağın içinden filtre çıkaramaz, bağlaçla istenen sözü düşüremez', () => {
  for (const x of ['“Ece’nin gönderdiği pdf” ifadesini bul', 'hem fren hem de batarya', 'fren ve batarya', 'fren ya da batarya', 'fren de batarya da']) {
    const a = sor(x);
    const b = mergeAsk(a, { from: 'Ece', with: null, room: null, words: ['fren'], file: 'pdf' }, x, dunya);
    assert.deepEqual(b.query, a.query, x);
  }
});
test('bağlaçlar cümledeki anlamıyla okunur: birlikte, en az biri, hariç', () => {
  for (const [metin, hepsi, biri, haric] of [
    ['Fren ve batarya', 'Fren batarya', [], []], ['fren ile batarya', 'fren batarya', [], []], ['Hem motor hem de batarya', 'motor batarya', [], []], ['HEM MOTOR HEM BATARYA', 'MOTOR BATARYA', [], []], ['motor da batarya da geçen mesajlar', 'motor batarya', [], []],
    ['Fren veya batarya', '', [['Fren', 'batarya']], []], ['Fren ya da batarya', '', [['Fren', 'batarya']], []], ['FREN YA DA BATARYA', '', [['FREN', 'BATARYA']], []], ['fren yada batarya', '', [['fren', 'batarya']], []], ['fren yahut batarya', '', [['fren', 'batarya']], []],
    ['ya fren ya batarya', '', [['fren', 'batarya']], []], ['ya fren ya da batarya geçen mesajı bul', '', [['fren', 'batarya']], []], ['fren, balata veya batarya', '', [['fren', 'balata', 'batarya']], []], ['fren veya balata ya da batarya', '', [['fren', 'balata', 'batarya']], []], ['fren ve/veya batarya', '', [['fren', 'batarya']], []],
    ['Fren ama batarya değil', 'Fren', [], ['batarya']], ['fren ama batarya degil', 'fren', [], ['batarya']], ['fren fakat batarya olmasın', 'fren', [], ['batarya']], ['fren, ancak batarya hariç', 'fren', [], ['batarya']], ['fren geçsin lakin batarya geçmesin', 'fren', [], ['batarya']], ['batarya değil fren', 'fren', [], ['batarya']], ['batarya değil de motor', 'motor', [], ['batarya']],
    ['Batarya hariç motor raporları', 'motor', [], ['Batarya']], ['BATARYA HARİÇ MOTOR RAPORLARI', 'MOTOR', [], ['BATARYA']], ['batarya haric motor raporlari', 'motor', [], ['batarya']], ['motor raporları, batarya hariç', 'motor', [], ['batarya']], ['batarya dışında motor', 'motor', [], ['batarya']], ['Batarya dışındaki motor raporlarını bul', 'motor', [], ['Batarya']],
    ['batarya içermeyen motor raporları', 'motor', [], ['batarya']], ['içinde batarya geçmeyen motor mesajları', 'motor', [], ['batarya']], ['batarya raporu hariç motor', 'motor', [], ['batarya']], ['batarya olmaması şartıyla motor raporları', 'motor', [], ['batarya']], ['motoru ara ama bataryayı hariç tut', 'motoru', [], ['batarya']],
    ['ne motor ne de batarya geçen fren mesajları', 'fren', [], ['motor', 'batarya']], ['fren ve batarya hariç motor raporları', 'motor', [], ['fren', 'batarya']], ['fren veya batarya hariç motor', 'motor', [], ['fren', 'batarya']], ['fren veya balata ama batarya değil', '', [['fren', 'balata']], ['batarya']],
    ['Kablo mu konnektör mü bozuk', 'bozuk', [['Kablo', 'konnektör']], []], ['fren mi yoksa batarya mı arızalı', 'arızalı', [['fren', 'batarya']], []], ['batarya yazmayan motor raporları', 'motor', [], ['batarya']], ['fren raporları, batarya içermeyen', 'fren', [], ['batarya']], ['bataryayla ilgili olmayan motor mesajları', 'motor', [], ['batarya']],
  ] as const) assert.deepEqual(kosul(metin), [hepsi, biri, haric], metin);
});
test('bağlacın iki yanındaki söz öbekleri bölünmez, ortak sözcük ikisine de aittir', () => {
  for (const [metin, hepsi, biri, haric] of [
    ['fren veya batarya testi', 'testi', [['fren', 'batarya']], []], ['fren testi veya batarya testi', '', [['fren testi', 'batarya testi']], []], ['motor kontrol veya batarya yönetim yazılımı', 'yazılımı', [['motor kontrol', 'batarya yönetim']], []],
    ['T-38 fren veya balata raporu', 'T-38', [['fren', 'balata']], []], ['T-38 veya T-40 fren raporu', 'fren', [['T-38', 'T-40']], []], ['batarya kartı veya kablosu', 'batarya', [['kartı', 'kablosu']], []], ['motor raporu veya batarya raporu', '', [['motor', 'batarya']], []],
    ['sahada fren veya batarya', 'sahada', [['fren', 'batarya']], []], ['fren ve balata veya batarya', '', [['fren balata', 'batarya']], []], ['“fren testi” veya “balata”', '', [['"fren testi"', '"balata"']], []], ['“fren testi” geçen ama “balata” geçmeyen mesajlar', '"fren testi"', [], ['"balata"']],
    ['fren testi hariç batarya', 'batarya', [], ['fren testi']], ['motor kontrol yazılımı ve sürücü', 'motor kontrol yazılımı sürücü', [], []],
  ] as const) assert.deepEqual(kosul(metin), [hepsi, biri, haric], metin);
});
test('hariç tutmayan “değil”, “dışında” ve “olmayan” aranan sözü atmaz', () => {
  for (const [metin, hepsi] of [
    ['sadece batarya değil motor da', 'batarya motor'], ['yalnızca batarya değil, motor da', 'batarya motor'], ['fren raporu değil mi', 'fren'], ['sensör hazır değil diyen mesaj', 'sensör hazır'], ['testi geçmeyen kartın raporu', 'testi kartın'], ['sensörü olmayan kart', 'sensörü kart'],
    ['kalibrasyon olmadan ölçüm', 'kalibrasyon ölçüm'], ['limit dışında kalan ölçümler', 'limit kalan ölçümler'], ['harici sensör', 'harici sensör'], ['dış aydınlatma', 'dış aydınlatma'], ['bunun dışında fren raporu', 'fren'], ['uygun olmayan raporlar', 'uygun'], ['sahada olmayan kart', 'sahada kart'], ['kablo mu bozuk', 'kablo bozuk'],
  ] as const) assert.deepEqual(kosul(metin), [hepsi, [], []], metin);
  // Bağlaç olmayan benzerleri ve bağlaçsız kalan yan: aranan söz kaybolmaz.
  for (const [metin, hepsi] of [['DA modülünün raporu', 'DA modülünün'], ['Veysel’in kartı', 'Veysel kartı'], ['fren/batarya', 'fren/batarya'], ['CAN-FD ve RS-485', 'CAN-FD RS-485'], ['hemzemin geçit', 'hemzemin geçit'], ['fren veya', 'fren'], ['ya da fren', 'fren'], ['dosya veya rapor', ''], ['3,3 V testi', '3,3 testi'], ['motorla ilgili kart', 'motor kart']] as const) assert.deepEqual(kosul(metin), [hepsi, [], []], metin);
});
test('neden, koşul ve karşıtlık bağlaçları aranmaz; sahadaki, bataryalar gibi ekler sözcüğü saklamaz', () => {
  for (const [metin, hepsi] of [
    ['fren bozuldu çünkü balata bitti', 'fren bozuldu balata bitti'], ['fren aşındı, dolayısıyla balata değişti', 'fren aşındı balata değişti'], ['balata bitti bu yüzden fren tutmuyor', 'balata bitti fren tutmuyor'], ['eğer fren varsa batarya raporunu bul', 'fren batarya'], ['fren ise balata', 'fren balata'],
    ['fren geçmesi şartıyla batarya', 'fren batarya'], ['sadece fren', 'fren'], ['fren hatta balata bile', 'fren balata'], ['oysa fren zaten sağlam', 'fren sağlam'],
  ] as const) assert.deepEqual(kosul(metin), [hepsi, [], []], metin);
  assert.deepEqual(['sahadaki', 'bataryalar', 'motorlardaki', 'kabindekiler', 'yazılımınki'].map(stemOf), ['saha', 'batarya', 'motor', 'kabin', 'yazılım']);
});
test('bağlaçla anılan kişiler: ikisinin yazdıkları, birinin dışındakiler', () => {
  const [ece, mert] = [kimlik('Ece'), kimlik('Mert')], kisi = (x: string) => { const { from, with: ile, notFrom, text } = sor(x).query; return [from, ile, notFrom, text]; };
  assert.deepEqual(kisi('Ece veya Mert’in gönderdiği fren raporu'), [[ece, mert], [], [], 'fren']);
  assert.deepEqual(kisi('Ece ve Mert’in yazdıkları'), [[ece, mert], [], [], '']);
  assert.deepEqual(kisi('Ece hariç fren raporunu kim paylaştı'), [[], [], [ece], 'fren']);
  assert.deepEqual(kisi('Ece değil Mert’in gönderdiği rapor'), [[mert], [], [ece], '']);
  assert.deepEqual(kisi('Mert ile konuştuğumuz fren raporu'), [[], [mert], [], 'fren']);
  assert.deepEqual(kisi('Fren raporunu Ece mi yoksa Mert mi gönderdi'), [[ece, mert], [], [], 'Fren']);
  assert.deepEqual(['araç testleri kanalı hariç fren raporu', 'araç testleri kanalındaki fren raporu'].map((x) => { const { rooms, notRooms, text } = sor(x).query; return [rooms, notRooms, text]; }), [[[], ['R11'], 'fren'], [['R11'], [], 'fren']]);
  assert.deepEqual(['#batarya kanalı hariç batarya sürümü', 'batarya-test kanalı dışında batarya testi', 'fren veya batarya testi', 'fren veya #batarya-test kanalı'].map((x) => { const { rooms, notRooms, text, any } = sor(x).query; return [rooms, notRooms, text, any]; }),
    [[[], ['R04'], 'batarya', []], [[], ['R07'], 'batarya testi', []], [[], [], 'testi', [['fren', 'batarya']]], [['R07'], [], 'fren', []]], 'kanalın adı aranan söz de olabilir');
  assert.deepEqual(['pdf veya excel dosyaları', 'pdf olmayan dosyalar', 'pdf dosyası', 'beni etiketlemeyen mesajlar'].map((x) => { const { file, quick } = sor(x).query; return [file, quick]; }), [['any', null], ['any', null], ['pdf', null], [null, null]]);
});
test('okunan koşullar gerçekten o mesajları bırakır', () => {
  const mesajlar = ['Fren testi bitti.', 'Bataryanın testi bitti.', 'FREN ile batarya birlikte denendi.', 'Motor ölçümü hazır.', 'Motorun bataryası ölçüldü.'];
  const ctx = { me: 'U01', room: () => undefined, head: () => 'other', kept: () => false, project: () => null }, cikan = (x: string) => mesajlar.flatMap((text, i) => (matcher({ ...sor(x).query, file: null }, ctx)(searchable({ id: `${i}`, room: 'R', at: 1, edited: 1, root: null, from: 'U02', text, mentions: [], files: [], quotes: [] })) ? [i + 1] : []));
  assert.deepEqual(Object.fromEntries(['Fren ve batarya', 'Fren veya batarya', 'Fren ya da batarya', 'Fren ama batarya değil', 'Batarya hariç motor raporları', 'Hem motor hem de batarya', 'ne fren ne batarya'].map((x) => [x, cikan(x)])),
    { 'Fren ve batarya': [3], 'Fren veya batarya': [1, 2, 3, 5], 'Fren ya da batarya': [1, 2, 3, 5], 'Fren ama batarya değil': [1], 'Batarya hariç motor raporları': [4], 'Hem motor hem de batarya': [5], 'ne fren ne batarya': [4] });
});
test('devam sorusu öncekinin kişisini, sözcüklerini ve dosyasını korur', () => {
  const ilk = sor('Ece’nin araç testlerinde paylaştığı T-38 fren raporunun en güncel hali hangisi?'), sonra = sor('Eski mesajları da tara', ilk);
  assert.deepEqual([sonra.query, sonra.past, sonra.latest], [ilk.query, true, true]);
  assert.deepEqual(pastRange(sonra.query, BUGUN, 6).since, '2026-07-05');
  const hafta = sor('geçen hafta', ilk);
  assert.deepEqual([hafta.query.since, hafta.query.until, hafta.query.text, hafta.past, hafta.period], ['2026-12-28', '2027-01-03', 'T-38 fren', false, 'geçen hafta']);
  const son = sor('Sunucudaki son hâlini tekrar kontrol et', ilk);
  assert.deepEqual([son.again, son.query], [true, ilk.query]);
  assert.deepEqual(sor('Mert’in .blf kaydı', ilk).query.text, '', 'yeni soru öncekini taşımaz');
});
test('aynı adlı iki kişi varsa ikisi de sunulur, tam ad tek kişidir', () => {
  const iki = { ...dunya, people: [...ornek.people, { id: 'X1', name: 'Selin Ak', username: 'selin.ak' }, { id: 'X2', name: 'Selin Er', username: 'selin.er' }].filter((p) => p.name !== 'Selin') };
  const a = readAsk('Selin’in gönderdiği rapor', iki, null);
  assert.deepEqual([a.choices, a.query.from], [['X1', 'X2'], ['X1', 'X2']]);
  assert.deepEqual(readAsk('Selin Er’in gönderdiği rapor', iki, null).query.from, ['X2']);
});
test('modelin yanıtı ancak cümlede geçeni ekler; tarih, izin ve uydurulan ad alınmaz', () => {
  const metin = 'Ece’nin T-38 fren raporu', a = sor(metin);
  const b = mergeAsk(a, { from: 'Mert', with: null, room: 'motor-test', words: ['T-38', 'fren', 'balata'], file: 'pdf' }, metin, dunya);
  assert.deepEqual([b.query.from, b.query.rooms, b.query.text, b.query.file, b.past, b.query.since], [[kimlik('Ece')], [], 'T-38 fren', 'any', false, null]);
  assert.deepEqual(mergeAsk(a, null, metin, dunya), a);
});
test('kök, arama için kısalır', () => {
  assert.deepEqual(['kalibrasyonunu', 'tablosunun', 'fren', 't-38', 'dengeleme'].map(stemOf), ['kalibrasyon', 'tablos', 'fren', 't-38', 'dengeleme']);
});
test('en güncel sürüm: düzeltme seçilir, sonradan paylaşılan eski kopya seçilmez', () => {
  const m = (id: string, at: number, text: string, name: string, from = 'U11'): Post => ({ id, room: 'R11', at, edited: at, root: null, from, text, mentions: [], files: [{ id, name, type: 'application/pdf', size: null, path: null }], quotes: [] });
  const bir = m('a', 1, 'T-38 fren raporu ektedir.', 'T38_fren_v1.pdf'), iki = m('b', 2, 'Ölçüm birimini düzelttim, bu sürümü kullanın.', 'T38_fren_v2.pdf'), uc = m('c', 3, 'Bendeki eski kopya bu.', 'T38_fren_v1.pdf', 'U02');
  assert.deepEqual(bestVersion([uc, iki, bir], () => [bir, iki]), { post: iki, file: 'T38_fren_v2.pdf', why: iki });
  assert.equal(bestVersion([uc], () => []), null);
  assert.equal(bestVersion([bir, m('d', 4, 'yeniden', 'T38_fren_v1.pdf')], () => [])?.file, 'T38_fren_v1.pdf');
});
test('en güncel sürüm: “eski” ve “geçersiz” hangi dosya için söylendiyse ona sayılır', () => {
  const m = (id: string, at: number, text: string, name: string | null, from = 'U11'): Post => ({ id, room: 'R11', at, edited: at, root: null, from, text, mentions: [], files: name ? [{ id, name, type: 'application/pdf', size: null, path: null }] : [], quotes: [] });
  const bir = m('a', 1, 'T-38 fren raporu ektedir.', 'T38_fren_v1.pdf'), secilen = (yazi: string) => bestVersion([bir, m('b', 2, yazi, 'T38_fren_v2.pdf')], () => [])?.file;
  // Yeni dosyayı tanıtırken eskisini anan mesaj, kendi dosyasını eskitmez.
  for (const x of ['Eski sürümü kullanmayın, yenisi bu.', 'ESKİ SÜRÜMÜ KULLANMAYIN, YENİSİ BU.', 'Eski surumu kullanmayin, yenisi bu', 'Eski dosyayı silin, güncel rapor ekte.', 'Önceki yanlış dosyaydı, doğrusu bu.', 'Yanlış dosya atmışım, doğrusu bu.', 'v1 geçersiz, bunu kullanın.', 'Önceki raporu geri çektim.', 'Eskisini kullanmayın.', 'Eski sürüme göre düzelttim.', 'Eski sürümdeki hatalar giderildi.'])
    assert.equal(secilen(x), 'T38_fren_v2.pdf', x);
  // Olumsuzluk, soru ve başka bir şeyi niteleyen söz de öyle.
  for (const x of ['Bu sürüm geçersiz değil.', 'Eski sürüm değil, yenisi bu.', 'Bu sürüm geçersiz mi?', 'Eski motorun raporu.', 'Geçersiz ölçümleri çıkardım.', 'Bu raporu eski rapor formatında hazırladım.', 'Yanlış sürümle yapılan testi tekrarladım.', 'Asansörü kullanmayın.', 'v1 yerine v2’yi kullanın.', '2. sürüm ekte, 1. sürüm geçersiz.', 'Eski sürüm mü bu?', 'Araçta v3.8 sürümünü kullanın.', 'Yazılımın güncel sürümü v3.8.']) assert.equal(secilen(x), 'T38_fren_v2.pdf', x);
  for (const x of ['Bendeki eski kopya bu.', 'BENDEKİ ESKİ KOPYA BU.', 'Eski sürüm.', 'Eski hali, arşiv için ekliyorum.', 'Bu dosya geçersiz.', 'Bu sürüm geçersizdir, kullanmayın.', 'Yanlış dosya bu.', 'Bu sürüm eski, yenisini birazdan atacağım.', 'Bunu kullanmayın.', 'Lütfen bu raporu kullanmayın, düzeltip yenisini atacağım.', 'Bu güncel değil.', 'Raporu geri çektim.', 'v2 geçersiz.', 'Henüz kullanmayın.', 'Bu dosyayı dikkate almayın.', 'Bu sürüm iptal.', 'Eskisi bu.', 'Yenisi bu değil.', 'v2 yerine v1’i kullanın.'])
    assert.equal(secilen(x), 'T38_fren_v1.pdf', x);
  // Sonradan adıyla geçersiz sayılan sürüm de seçilmez.
  const iki = m('b', 2, 'Güncel rapor ekte.', 'T38_fren_v2.pdf'), sonra = (yazi: string) => bestVersion([bir, iki], () => [bir, iki, m('c', 3, yazi, null, 'U02')])?.file;
  assert.deepEqual(['v2 geçersiz, v1’i kullanın.', 'V2’Yİ KULLANMAYIN.', 'v2 geçersiz değil.', 'v2 geçersiz mi?', 'v1 geçersiz.', 'Bunu kullanmayın.'].map(sonra), ['T38_fren_v1.pdf', 'T38_fren_v1.pdf', 'T38_fren_v2.pdf', 'T38_fren_v2.pdf', 'T38_fren_v2.pdf', 'T38_fren_v2.pdf']);
  // Gerekçe olarak gerçekten düzeltildiğini söyleyen mesaj gösterilir.
  const neden = (yazi: string) => bestVersion([bir, iki], () => [bir, iki, m('c', 3, yazi, null)])?.why.text, kendi = 'Güncel rapor ekte.';
  assert.deepEqual([bestVersion([bir, m('b', 2, 'Rapor ekte.', 'T38_fren_v2.pdf')], (p) => [p, m('c', 3, 'Daha düzeltmedim.', null), m('d', 4, 'Birim hatasını düzelttim, bunu kullanın.', null)])?.why.id, neden('Birim hatasını düzelttim.')], ['d', kendi]);
});
