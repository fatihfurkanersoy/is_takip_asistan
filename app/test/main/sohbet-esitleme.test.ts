import { after, afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { ServerResponse } from 'node:http';
import { archiveKey, ChatArchive } from '../../src/main/chat-archive.ts';
import { Refusal } from '../../src/core/commands.ts';
import { sahteRocket } from '../sahte-rocket.ts';
import { bellek } from './kasa.ts';
import { BASLANGIC, DK, esitleyen, GUN, iso, klasorAc, SA, yaz } from './sohbet.ts';

const r = await sahteRocket();
let acik: ChatArchive[] = [], klasorler: string[] = [];
beforeEach(() => r.sifirla());
afterEach(() => {
  for (const a of acik) if (!a.closed) a.close();
  for (const k of klasorler) fs.rmSync(k, { recursive: true, force: true });
  acik = []; klasorler = [];
  assert.deepEqual(r.yasak, [], 'yalnız izin verilen GET uçları');
  assert.ok(r.esanli <= 1, `aynı anda ${r.esanli} istek`);
});
after(() => r.kapat());
async function kur(ayar: Parameters<typeof esitleyen>[1] = {}) {
  const x = await esitleyen(r, ayar);
  acik.push(x.arsiv); klasorler.push(x.klasor);
  return x;
}
const uc = (ad: string) => r.istekler.filter((x) => x.yol.includes(ad)).length;

test('ilk okuma son 14 günü alır, sınırdaki mesaj bir kez gelir, daha eskisi hiç gelmez', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' }, grup: { tur: 'p', ad: 'çekirdek' }, ozel: { tur: 'd', ad: 'Derya', kisiler: ['k7'] } };
  yaz(r, 'kanal', 'sinir', 'tam sınırda', BASLANGIC - 14 * GUN);
  yaz(r, 'kanal', 'eski', 'sınırdan eski', BASLANGIC - 14 * GUN - 1);
  yaz(r, 'kanal', 'yeni', 'dün', BASLANGIC - GUN);
  yaz(r, 'kanal', 'yorum', 'yalnız zincirde', BASLANGIC - SA, { tmid: 'yeni' });
  yaz(r, 'grup', 'g1', 'grupta', BASLANGIC - 2 * GUN);
  yaz(r, 'ozel', 'o1', 'özelden', BASLANGIC - 3 * GUN);
  const x = await kur();
  await x.gecsin(DK);
  assert.deepEqual((await x.metinler()).sort(), ['dün', 'grupta', 'tam sınırda', 'yalnız zincirde', 'özelden'].sort());
  assert.deepEqual([x.es.view.ready, x.es.view.total, x.es.view.problem], [3, 3, null]);
  assert.equal(x.arsiv.post('kanal', 'yorum')!.root, 'yeni');
});

test('aynı zaman damgalı 51 mesajın hepsi bir kez alınır, sayfa sınırı mesaj yutmaz', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'yoğun' } };
  for (let i = 0; i < 51; i++) yaz(r, 'kanal', `ayni${String(i).padStart(2, '0')}`, `aynı an ${i}`, BASLANGIC - GUN);
  for (let i = 0; i < 160; i++) yaz(r, 'kanal', `m${i}`, `mesaj ${i}`, BASLANGIC - 2 * GUN - i * DK);
  const x = await kur();
  await x.gecsin(3 * DK);
  assert.equal(new Set(await x.metinler()).size, 211);
  assert.equal(x.arsiv.stats.posts, 211);
  assert.equal(x.es.view.ready, 1);
});

test('istekler tek tek, en az bir saniye arayla ve dakikada en çok 20 gider; geçmiş 15’i aşmaz', async () => {
  for (let i = 0; i < 30; i++) {
    r.odalar[`o${i}`] = { tur: 'c', ad: `oda ${i}` };
    yaz(r, `o${i}`, `m${i}`, `mesaj ${i}`, BASLANGIC - GUN);
  }
  const x = await kur(), anlar: number[] = [];
  r.araya = (yol) => { anlar.push(x.saat.simdi); void yol; return false; };
  await x.gecsin(5 * DK);
  assert.equal(x.es.view.ready, 30);
  for (let i = 1; i < anlar.length; i++) assert.ok(anlar[i]! - anlar[i - 1]! >= 1000, 'bir saniye');
  for (const a of anlar) assert.ok(anlar.filter((b) => b >= a && b < a + DK).length <= 20, 'dakikada 20');
});

test('düzenleme ve silme sonraki turda gelir, eski sayfa düzenlemeyi geri almaz, silinen geri dönmez', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' } };
  yaz(r, 'kanal', 'a', 'ilk hâli', BASLANGIC - GUN);
  yaz(r, 'kanal', 'b', 'silinecek', BASLANGIC - GUN + DK);
  const x = await kur(), ilk = r.mesajlar.a!, silinecek = r.mesajlar.b!;
  await x.gecsin(3 * DK);
  Object.assign(r.mesajlar, { a: { ...ilk, msg: 'düzeltilmiş', _updatedAt: iso(x.saat.simdi) } });
  delete r.mesajlar.b;
  r.silinen.push({ _id: 'b', rid: 'kanal', _deletedAt: iso(x.saat.simdi) });
  r.odalar.kanal!.guncel = x.saat.simdi;
  await x.gecsin(3 * DK);
  assert.deepEqual(await x.metinler(), ['düzeltilmiş']);
  const { readPost } = await import('../../src/core/chat/message.ts');
  x.arsiv.save({ room: 'kanal', reads: [readPost(ilk), readPost(silinecek)] as never });
  assert.deepEqual(await x.metinler(), ['düzeltilmiş'], 'gecikmiş eski sayfa hiçbir şeyi değiştirmez');
});

test('oda özetine yansımayan düzenleme en geç bir saatte bulunur', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'sessiz' } };
  yaz(r, 'kanal', 'a', 'saat 14.00', BASLANGIC - GUN);
  const x = await kur();
  await x.gecsin(3 * DK);
  Object.assign(r.mesajlar.a!, { msg: 'saat 15.30', _updatedAt: iso(x.saat.simdi) });
  await x.gecsin(65 * DK);
  assert.deepEqual(await x.metinler(), ['saat 15.30']);
});

test('21 gün kapalı kalınca bütün boşluk tamamlanır, eski kayıtlar durur, aradaki düzenleme ve silme de işlenir', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' }, ozel: { tur: 'd', ad: 'Derya', kisiler: ['k7'] } };
  yaz(r, 'kanal', 'aralik', 'aralıktan', BASLANGIC - 10 * GUN);
  yaz(r, 'kanal', 'silinen', 'silinecek', BASLANGIC - 9 * GUN);
  const ilk = await kur();
  await ilk.gecsin(5 * GUN / 24 / 60);
  await ilk.gecsin(5 * DK);
  ilk.es.stop(); ilk.arsiv.close();
  const donus = BASLANGIC + 26 * GUN;
  for (let g = 1; g <= 26; g++) for (let i = 0; i < 6; i++) yaz(r, i % 3 ? 'kanal' : 'ozel', `g${g}-${i}`, `gün ${g} mesaj ${i}`, BASLANGIC + g * GUN - i * SA);
  Object.assign(r.mesajlar.aralik!, { msg: 'aralıktan, düzeltildi', _updatedAt: iso(BASLANGIC + 3 * GUN) });
  delete r.mesajlar.silinen;
  r.silinen.push({ _id: 'silinen', rid: 'kanal', _deletedAt: iso(BASLANGIC + 4 * GUN) });
  const x = await kur({ klasor: ilk.klasor, kasa: ilk.kasa, an: donus });
  await x.gecsin(5 * DK);
  const m = await x.metinler();
  assert.equal(m.length, 1 + 26 * 6);
  assert.equal(new Set(m).size, m.length);
  assert.ok(m.includes('aralıktan, düzeltildi') && m.includes('gün 1 mesaj 0') && !m.includes('silinecek'));
  assert.equal(x.arsiv.start!.at, BASLANGIC, 'ilk başlangıç değişmez');
});

test('yarıda kapanınca kaldığı sayfadan sürer', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'uzun' } };
  for (let i = 0; i < 230; i++) yaz(r, 'kanal', `m${i}`, `mesaj ${i}`, BASLANGIC - i * 20 * DK);
  const ilk = await kur();
  ilk.es.tick();
  await ilk.saat.ilerle(4500);
  ilk.es.stop();
  const alinan = ilk.arsiv.stats.posts;
  assert.ok(alinan >= 50 && alinan < 230, `${alinan}`);
  ilk.arsiv.close();
  const once = uc('channels.history'), x = await kur({ klasor: ilk.klasor, kasa: ilk.kasa, an: BASLANGIC + DK });
  await x.gecsin(3 * DK);
  assert.equal(x.arsiv.stats.posts, 230);
  assert.ok(uc('channels.history') - once <= 4, 'okunmuş sayfalar yeniden istenmez');
});

test('429 gelince süre dolmadan elle yenileme ve yeniden açılış dahil hiçbir istek gitmez', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' } };
  yaz(r, 'kanal', 'a', 'merhaba', BASLANGIC - GUN);
  const ilk = await kur();
  let kapat = true;
  r.araya = (yol, y) => { if (!kapat || !yol.includes('history')) return false; y.writeHead(429, { 'retry-after': '240', 'content-type': 'application/json' }); y.end('{"success":false}'); return true; };
  await ilk.gecsin(DK);
  const sayi = r.istekler.length;
  assert.ok(ilk.es.view.rest, 'ne zaman deneneceği bilinir');
  ilk.es.enter(true);
  await ilk.gecsin(2 * DK);
  assert.equal(r.istekler.length, sayi);
  ilk.es.stop(); ilk.arsiv.close();
  kapat = false;
  const x = await kur({ klasor: ilk.klasor, kasa: ilk.kasa, an: BASLANGIC + 3 * DK, bekleme: ilk.hafiza.bekleme });
  x.es.enter(true);
  await x.saat.ilerle(30_000);
  assert.equal(r.istekler.length, sayi, 'program yeniden açılınca da beklenir');
  await x.gecsin(4 * DK);
  assert.deepEqual(await x.metinler(), ['merhaba']);
});

test('neden beklendiği ayrı söylenir: sınır, sunucu hatası ve ulaşılamayan sunucu; program yeniden açılınca da', async () => {
  const yanit = (kod: number) => (_: string, y: ServerResponse) => { y.writeHead(kod, { 'content-type': 'application/json' }); y.end('{"success":false}'); return true; };
  const durumlar = [['busy', yanit(429), 'rest'], ['error', yanit(503), 'rest'], ['lost', (_: string, y: ServerResponse) => { y.destroy(); return true; }, null]] as const;
  for (const [neden, araya, elle] of durumlar) {
    r.sifirla();
    r.odalar = { kanal: { tur: 'c', ad: 'motor-test' } };
    r.araya = araya;
    const ilk = await kur();
    await ilk.gecsin(30_000);
    assert.equal(ilk.es.view.rest?.why, neden);
    ilk.es.stop(); ilk.arsiv.close();
    const x = await kur({ klasor: ilk.klasor, kasa: ilk.kasa, an: BASLANGIC + 40_000, bekleme: ilk.hafiza.bekleme });
    assert.equal(x.es.view.rest?.why, neden, 'program yeniden açılınca da');
    assert.equal(x.es.enter(true), elle, 'ulaşılamayan sunucu Yenile ile hemen denenir');
    await x.saat.ilerle(1000);
  }
});

test('sunucunun kendi hız sınırına çarpmadan ilerler', async () => {
  r.hiz = 10;
  for (let i = 0; i < 25; i++) { r.odalar[`o${i}`] = { tur: 'c', ad: `oda ${i}` }; yaz(r, `o${i}`, `m${i}`, `mesaj ${i}`, BASLANGIC - GUN); }
  const x = await kur();
  let red = 0;
  const once = r.araya;
  r.araya = once;
  await x.gecsin(8 * DK);
  red = Array.isArray(x.hafiza.bekleme) ? (x.hafiza.bekleme as unknown[]).length : 0;
  assert.equal(x.es.view.ready, 25);
  assert.equal(red, 0, '429 hiç alınmadı');
});

test('erişimi kapanan odanın içeriği gizlenir, üyelik bittiyse silinir, öbürleri sürer', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'açık' }, gizli: { tur: 'p', ad: 'kapanan' } };
  yaz(r, 'kanal', 'a', 'duran', BASLANGIC - GUN);
  yaz(r, 'gizli', 'b', 'gidecek', BASLANGIC - GUN);
  const x = await kur();
  await x.gecsin(3 * DK);
  r.odalar.gizli!.erisim = false;
  r.odalar.gizli!.guncel = x.saat.simdi;
  await x.gecsin(3 * DK);
  assert.equal(x.arsiv.rooms.get('gizli')!.sync.state, 'denied');
  assert.equal(x.es.view.missing, 1);
  assert.equal(x.arsiv.stats.posts, 2, 'yalnız erişim hatası silme kanıtı değildir');
  r.odalar.gizli!.uye = false;
  await x.gecsin(70 * DK);
  assert.equal(x.arsiv.rooms.get('gizli')!.sync.state, 'left');
  assert.deepEqual(await x.metinler(), ['duran']);
});

test('çıkarıldığım gruba geri alınınca eski mesajları da baştan gelir', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'açık' }, grup: { tur: 'p', ad: 'grup' } };
  yaz(r, 'kanal', 'a', 'duran', BASLANGIC - GUN);
  yaz(r, 'grup', 'b', 'grupta eski', BASLANGIC - 5 * GUN);
  const x = await kur(), aranan = { room: 'grup', words: 'balata', from: 0, to: BASLANGIC }, grup = () => x.arsiv.rooms.get('grup')!.sync;
  await x.gecsin(3 * DK);
  x.arsiv.save({ room: 'grup', words: aranan, asked: true });
  x.arsiv.save({ room: 'kanal', words: { ...aranan, room: 'kanal' }, asked: true });
  Object.assign(r.odalar.grup!, { uye: false, erisim: false, guncel: x.saat.simdi });
  await x.gecsin(25 * SA);
  assert.deepEqual([grup().state, await x.metinler()], ['left', ['duran']]);
  // İçerik silindi: o odada daha önce aranmış sözcük de yeniden aranabilmeli.
  assert.deepEqual([x.arsiv.askedWords(aranan), x.arsiv.askedWords({ ...aranan, room: 'kanal' })], [false, true]);
  Object.assign(r.odalar.grup!, { uye: true, erisim: true, guncel: x.saat.simdi });
  yaz(r, 'grup', 'c', 'grupta yeni', x.saat.simdi);
  await x.gecsin(25 * SA);
  assert.deepEqual([grup().state, grup().scan, grup().done !== null], ['ok', null, true]);
  assert.deepEqual(await x.metinler(), ['grupta yeni', 'duran', 'grupta eski']);
  assert.deepEqual(x.arsiv.missing('grup', BASLANGIC - 14 * GUN, x.saat.simdi - 2 * SA), [], 'arada boşluk kalmaz');
});
test('herkese açık kanaldan çıkıp dönünce duran mesajlar yeniden indirilmez', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'açık' }, kal: { tur: 'c', ad: 'kaldığım' } };
  yaz(r, 'kanal', 'a', 'duran', BASLANGIC - 5 * GUN);
  yaz(r, 'kal', 'b', 'öbürü', BASLANGIC - 5 * GUN);
  const x = await kur();
  await x.gecsin(3 * DK);
  Object.assign(r.odalar.kanal!, { uye: false, guncel: x.saat.simdi });
  await x.gecsin(25 * SA);
  assert.equal(x.arsiv.rooms.get('kanal')!.sync.state, 'left');
  const onceki = uc('channels.history');
  Object.assign(r.odalar.kanal!, { uye: true, guncel: x.saat.simdi });
  yaz(r, 'kanal', 'c', 'yokken yazılan', x.saat.simdi - SA);
  await x.gecsin(25 * SA);
  assert.deepEqual([x.arsiv.rooms.get('kanal')!.sync.state, uc('channels.history') - onceki], ['ok', 0]);
  assert.deepEqual(await x.metinler(), ['yokken yazılan', 'öbürü', 'duran']);
});

test('reddedilen anahtar eşitlemeyi durdurur, başka hesabın yanıtı kullanılmaz', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' } };
  const x = await kur();
  r.araya = (_, y) => { y.writeHead(401, { 'content-type': 'application/json' }); y.end('{}'); return true; };
  await x.gecsin(DK);
  assert.equal(x.durum.red, 1);
  r.araya = (yol, y) => { if (!yol.includes('/me')) return false; y.writeHead(200, { 'content-type': 'application/json' }); y.end('{"_id":"baskasi","username":"x"}'); return true; };
  await x.gecsin(2 * DK);
  assert.match(x.es.view.problem!, /başka bir hesap/);
  assert.equal(x.arsiv.stats.posts, 0);
});

test('değişim akışı olmayan sürümde geçmişten okunur, silinen de anlaşılır', async () => {
  r.olmayan.add('chat.syncMessages');
  r.odalar = { kanal: { tur: 'c', ad: 'eski sürüm' } };
  yaz(r, 'kanal', 'a', 'duran', BASLANGIC - SA);
  yaz(r, 'kanal', 'b', 'silinecek', BASLANGIC - 2 * SA);
  const x = await kur();
  await x.gecsin(3 * DK);
  delete r.mesajlar.b;
  yaz(r, 'kanal', 'c', 'yeni', x.saat.simdi);
  await x.gecsin(4 * DK);
  assert.deepEqual(await x.metinler(), ['yeni', 'duran']);
  assert.equal(uc('syncMessages'), 1, 'olmayan uç yeniden denenmez');
});

test('temizlenen dönem yeniden başlayınca ve sonraki turda geri gelmez', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' }, ozel: { tur: 'd', ad: 'Derya', kisiler: ['k7'] } };
  yaz(r, 'kanal', 'a', 'kanalda eski', BASLANGIC - 5 * GUN);
  yaz(r, 'ozel', 'b', 'özelde eski', BASLANGIC - 5 * GUN);
  yaz(r, 'ozel', 'c', 'özelde yeni', BASLANGIC - GUN);
  const x = await kur();
  await x.gecsin(3 * DK);
  const donem = { from: BASLANGIC - 6 * GUN, to: BASLANGIC - 4 * GUN, dm: true };
  assert.equal(x.arsiv.countIn(donem), 1);
  x.arsiv.clear(donem);
  Object.assign(r.mesajlar.b!, { msg: 'özelde eski, düzenlendi', _updatedAt: iso(x.saat.simdi) });
  r.odalar.ozel!.guncel = x.saat.simdi;
  await x.gecsin(3 * DK);
  assert.deepEqual(await x.metinler(), ['özelde yeni', 'kanalda eski']);
  assert.equal(x.arsiv.missing('ozel', donem.from, donem.to).length, 1, 'temizlenen dönem okunmuş sayılmaz');
});
test('temizlenen dönem gruptan çıkıp dönünce de geri gelmez, okunmuş sayılmaz ve istenince yine taranabilir', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'açık' }, grup: { tur: 'p', ad: 'grup' } };
  yaz(r, 'grup', 'a', 'temizlenecek', BASLANGIC - 5 * GUN);
  yaz(r, 'grup', 'b', 'duracak', BASLANGIC - GUN);
  const x = await kur(), donem = { from: BASLANGIC - 6 * GUN, to: BASLANGIC - 4 * GUN };
  await x.gecsin(3 * DK);
  x.arsiv.clear({ ...donem, dm: false });
  Object.assign(r.odalar.grup!, { uye: false, erisim: false, guncel: x.saat.simdi });
  await x.gecsin(25 * SA);
  Object.assign(r.odalar.grup!, { uye: true, erisim: true, guncel: x.saat.simdi });
  await x.gecsin(25 * SA);
  assert.deepEqual(await x.metinler(), ['duracak']);
  assert.deepEqual(x.arsiv.missing('grup', BASLANGIC - 14 * GUN, BASLANGIC), [{ room: 'grup', ...donem }]);
});

test('ilk günün mesajı 365 gün sonra durur, yeni yorum eski ana mesajına bağlanır', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' } };
  yaz(r, 'kanal', 'kok', 'ilk günün mesajı', BASLANGIC - DK);
  let x = await kur();
  await x.gecsin(3 * DK);
  for (const gun of [15, 90, 365]) {
    x.es.stop(); x.arsiv.close();
    yaz(r, 'kanal', `y${gun}`, `${gun}. günün yorumu`, BASLANGIC + gun * GUN, { tmid: 'kok' });
    x = await kur({ klasor: x.klasor, kasa: x.kasa, an: BASLANGIC + gun * GUN + DK });
    await x.gecsin(3 * DK);
  }
  assert.deepEqual(await x.metinler(), ['365. günün yorumu', '90. günün yorumu', '15. günün yorumu', 'ilk günün mesajı']);
  assert.equal(x.arsiv.post('kanal', 'y365')!.root, 'kok');
});

test('sıklık ekrana göre değişir, duraklatınca otomatik istek gitmez', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' } };
  const x = await kur();
  await x.gecsin(3 * DK);
  const olc = async (gorunen: 0 | 1 | 2) => { x.durum.gorunen = gorunen; await x.gecsin(5 * DK); const once = uc('rooms.get'); await x.gecsin(60 * DK); return uc('rooms.get') - once; };
  const [chat, baska, tepsi] = [await olc(0), await olc(1), await olc(2)];
  assert.ok(chat >= 55 && chat <= 61 && baska >= 28 && baska <= 31 && tepsi >= 11 && tepsi <= 13, `${chat} ${baska} ${tepsi}`);
  x.durum.hiz = 'paused';
  const once = r.istekler.length;
  await x.gecsin(30 * DK);
  assert.equal(r.istekler.length, once);
});

test('özel mesajlar kapalıyken özel odalar okunmaz', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'motor-test' }, ozel: { tur: 'd', ad: 'Derya', kisiler: ['k7'] } };
  yaz(r, 'ozel', 'b', 'özel', BASLANGIC - GUN);
  yaz(r, 'kanal', 'a', 'genel', BASLANGIC - GUN);
  const x = await kur();
  x.durum.ozel = false;
  await x.gecsin(3 * DK);
  assert.deepEqual(await x.metinler(), ['genel']);
  assert.equal(uc('im.history'), 0);
  x.durum.ozel = true;
  await x.gecsin(3 * DK);
  assert.equal(x.arsiv.stats.posts, 2, 'açılınca kaldığı yerden tamamlanır');
});

test('arşiv dosyasında ne metin ne ad açıkta durur, anahtar yoksa açılmaz, korunamıyorsa hiç yazılmaz', async () => {
  r.odalar = { kanal: { tur: 'c', ad: 'gizlikanal' } };
  yaz(r, 'kanal', 'a', 'çok gizli cümle', BASLANGIC - GUN, { file: { _id: 'f1', name: 'gizlidosya.pdf', type: 'application/pdf' } });
  const x = await kur();
  await x.gecsin(2 * DK);
  x.es.stop(); x.arsiv.close();
  const ham = fs.readFileSync(x.dosya).toString('latin1') + fs.readFileSync(x.dosya).toString('utf8');
  for (const parca of ['gizli', 'Ahmet', 'Deneme', r.url]) assert.ok(!ham.includes(parca), parca);
  await assert.rejects(archiveKey(bellek(), false), Refusal);
  await assert.rejects(archiveKey({ save: async () => false, load: async () => null, clear: async () => {} }, true), /şifreli saklamaya izin vermiyor/);
  const k = klasorAc();
  klasorler.push(k);
  assert.throws(() => ChatArchive.open(x.dosya, Buffer.alloc(32, 7)), /açılamıyor/);
});
