import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestVersion, mergeAsk, pastRange, periodIn, readAsk, stemOf, type AskWorld } from '../../../src/core/chat/ask.ts';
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
