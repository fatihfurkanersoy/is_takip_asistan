// Süre eşitlemesi: ne zaman hangi dönem okunur, sıra, gece taraması, yarım okuma, hesap değişimi. Sunucu sahtedir, bu dosyada hiçbir şey yazılmaz.
import { after, afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ServerResponse } from 'node:http';
import path from 'node:path';
import { checkedAt, lastCheck } from '../../src/core/time-cover.ts';
import { ANAHTAR } from '../sahte-gitlab.ts';
import { an } from '../core/yardim.ts';
import { BUGUN, DAKIKA, kapat, kisa, kur, okunan, s, satir, sifirla, sure, yazilan } from './sure-kur.ts';

beforeEach(sifirla);
afterEach(() => assert.deepEqual(yazilan(), [], 'eşitleme GitLab’a yazmaz'));
after(kapat);
const SON14 = '2026-12-11…2026-12-26', json = { 'content-type': 'application/json' };
const graphql = (kod: number, govde: unknown) => (yol: string, yanit: ServerResponse) => yol.startsWith('/api/graphql') && !!yanit.writeHead(kod, json).end(typeof govde === 'string' ? govde : JSON.stringify(govde));

test('açılış, günlüğe giriş, Yenile ve tepside geçen 30 dakika: dördü de yeni okuma başlatır', async () => {
  const k = await kur();
  k.times.tick();
  await k.bitsin();
  assert.deepEqual(okunan(), [SON14]);
  k.times.tick();
  await k.bitsin();
  assert.equal(okunan().length, 1, 'süresi gelmeden yeniden okunmaz');
  s.istekler.length = 0;
  k.times.enter();
  await k.bitsin();
  // Önce son iki hafta, sonra küçük parçalarla iki aya kadar.
  assert.deepEqual(okunan(), [SON14, '2026-11-27…2026-12-12', '2026-11-13…2026-11-28', '2026-10-30…2026-11-14', '2026-10-24…2026-10-31']);
  s.istekler.length = 0;
  k.times.enter();
  await k.bitsin();
  assert.deepEqual(okunan(), [SON14], 'güncel eski günler yeniden istenmez');
  s.istekler.length = 0;
  k.times.refresh('2026-12-21', '2026-12-27');
  await k.bitsin();
  assert.deepEqual(okunan(), ['2026-12-20…2026-12-26'], 'gelecek günler istenmez');
  s.istekler.length = 0;
  k.saat.simdi += 30 * DAKIKA;
  k.times.tick();
  await k.bitsin();
  assert.deepEqual([okunan(), s.enCok], [[SON14], 1]);
});

test('görünen günler her girişte okunur: ay görünümünde son kontrol girişin saatidir, istek sayısı artmaz', async () => {
  const k = await kur(), son = (from: string, to: string) => [checkedAt(k.times.view.covers, from, to), lastCheck(k.times.view.covers, from, to)];
  k.times.enter('2026-12-01', BUGUN);
  await k.bitsin();
  assert.equal(okunan()[0], '2026-11-30…2026-12-26', 'ayın başı son iki haftayla aynı istektedir');
  s.istekler.length = 0;
  k.saat.simdi += 12 * DAKIKA;
  k.times.enter('2026-12-01', BUGUN);
  await k.bitsin();
  assert.deepEqual([okunan(), son('2026-12-01', BUGUN)], [['2026-11-30…2026-12-26'], [k.saat.simdi, k.saat.simdi]]);
  // Geçmiş bir ay açıkken onun günleri de okunur. Uzun dönemde en çok bir parça, kalanı eskiyince.
  s.istekler.length = 0;
  k.saat.simdi += 5 * DAKIKA;
  k.times.enter('2026-11-01', '2026-11-30');
  await k.bitsin();
  assert.deepEqual([okunan(), son('2026-11-01', '2026-11-30')], [[SON14, '2026-10-31…2026-12-01'], [k.saat.simdi, k.saat.simdi]]);
  s.istekler.length = 0;
  k.saat.simdi += 5 * DAKIKA;
  k.times.enter('2026-10-25', BUGUN);
  await k.bitsin();
  assert.deepEqual([okunan(), son('2026-10-25', BUGUN)[1]], [['2026-11-24…2026-12-26'], k.saat.simdi]);
});

test('zil: temizlenen bildirim geçmişte durur, ekranda görünüp giden uyarı yalnız geçmişe düşer ve zili çaldırmaz', async () => {
  const k = await kur(), metin = () => k.bell.view.items.map((x) => [x.text, x.about, !!x.past]);
  k.bell.ring({ text: 'eşitlendi', about: '1/0', go: 'times' });
  k.bell.see();
  const { seen } = k.bell.view;
  k.saat.simdi += DAKIKA;
  k.bell.note('Bağlanmadan tiklendi', 'Depo sayımı');
  k.saat.simdi += DAKIKA;
  k.bell.note('Bağlanmadan tiklendi', 'Depo sayımı');
  k.bell.see();
  assert.deepEqual([metin(), k.bell.view.items[0]!.at, k.bell.view.seen], [[['Bağlanmadan tiklendi', 'Depo sayımı', true], ['eşitlendi', '1/0', false]], k.saat.simdi, seen], 'aynı uyarı bir kez yazılır, görülmemiş bildirim sayılmaz');
  k.bell.clear();
  assert.deepEqual(metin().map((x) => x[2]), [true, true]);
  k.saat.simdi += 31 * 24 * 60 * DAKIKA;
  assert.deepEqual(metin(), [], 'otuz günden eskisi görünmez');
  k.saat.simdi -= 31 * 24 * 60 * DAKIKA;
  k.bell.wipe();
  assert.deepEqual(metin(), []);
  k.records.setDemo(true);
  k.bell.note('Örnekte', '');
  k.records.setDemo(false);
  assert.deepEqual(metin(), []);
});

test('ilk almadan sonra “son gelenler” boş başlar, sonra gelen görünür', async () => {
  const k = await kur({ ilk: true });
  s.sureler = [sure(31, '2026-12-20', 60, 'Eski')];
  k.times.enter('2026-12-16', BUGUN);
  await k.bitsin();
  assert.equal(k.times.view.first, null);
  const yeni = () => Object.values(k.records.own.state.workEntries).filter((e) => e.createdAt > k.times.view.tidied).map((e) => e.title);
  assert.deepEqual([yeni(), Object.keys(k.records.own.state.workEntries).length], [[], 1]);
  k.saat.simdi += DAKIKA;
  s.sureler!.push(sure(31, '2026-12-21', 30, 'Yeni'));
  k.times.enter('2026-12-16', BUGUN);
  await k.bitsin();
  assert.deepEqual(yeni(), ['Yeni']);
  k.times.tidy();
  assert.deepEqual(yeni(), []);
});

test('1.11.0’dan güncelleyende daha önce alınmış süreler “son gelen” sayılmaz', async () => {
  const k = await kur();
  s.sureler = [sure(31, '2026-12-20', 60, 'Eski')];
  k.times.enter('2026-12-16', BUGUN);
  await k.bitsin();
  // 1.11.0’da bu bilgi yoktu.
  k.records.own.setMeta('timesTidied', null);
  k.saat.simdi += DAKIKA;
  k.times.reset();
  assert.deepEqual([k.times.view.tidied, satir(k, 'Eski').createdAt < k.times.view.tidied], [k.saat.simdi, true]);
  const { tidied } = k.times.view;
  k.saat.simdi += DAKIKA;
  k.times.reset();
  assert.equal(k.times.view.tidied, tidied, 'sonraki açılışlar listeyi boşaltmaz');
});

test('seçilen dönem iki aylık taramanın önüne geçer, güncel dönem için istek gitmez', async () => {
  const k = await kur();
  k.durus.araya = () => { k.durus.araya = null; k.times.look('2026-11-02', '2026-11-08'); k.times.look('2026-08-03', '2026-08-09'); };
  k.times.enter();
  await k.bitsin();
  // Zaten sırada olan parça ikinci kez istenmez, öne geçer.
  assert.deepEqual(okunan().slice(0, 4), [SON14, '2026-10-30…2026-11-14', '2026-08-02…2026-08-10', '2026-11-27…2026-12-12']);
  assert.equal(okunan().length, 6);
  s.istekler.length = 0;
  k.times.look('2026-11-02', '2026-11-08');
  k.times.look('2026-12-21', '2026-12-27');
  await k.bitsin();
  assert.deepEqual(okunan(), []);
  // İki aydan eski dönem ancak seçilince okunur, eskiyince yeniden.
  k.times.look('2026-07-01', '2026-07-31');
  await k.bitsin();
  assert.deepEqual(okunan(), ['2026-06-30…2026-08-01']);
  k.saat.simdi += 31 * DAKIKA;
  k.times.look('2026-07-01', '2026-07-31');
  await k.bitsin();
  assert.equal(okunan().length, 2);
});

test('okunan süreler işaretli gelir, iki kez eşitlemek hiçbir şeyi yinelemez, zile tek bildirim düşer', async () => {
  s.sureler = [sure(31, '2026-12-22', 30, 'Test'), sure(31, '2026-12-22', 45, 'Rapor'), sure(32, '2026-11-20', 60), sure(31, '2026-12-22', 480, '', { kim: 'ahmet' })];
  const k = await kur(), id = k.yaz('2026-12-22', 'Rapor', 45);
  for (let i = 0; i < 2; i++) {
    k.times.enter();
    await k.bitsin();
    assert.deepEqual(kisa(k), [['Şarj eğrisi raporu', 60, 'done', null], ['Rapor', 45, 'done', null], ['Test', 30, 'done', null]]);
  }
  assert.deepEqual([k.bell.view.items.map((x) => x.about), k.records.own.state.workEntries[id]!.source!.ids.length, k.times.view.problem], [['2/1'], 1, null]);
  assert.equal(checkedAt(k.times.view.covers, '2026-10-25', BUGUN), k.saat.simdi);
  assert.equal(k.records.own.history().length, 1, 'eşitleme geri alma sırasına girmez');
  // Kendi eklediğimiz satırı geri almak, süresi GitLab’da olduğu için satırı silmez.
  const r = k.records.own.undo();
  assert.match(r.notice!, /Süresi GitLab’da duran satır günlükte kaldı/);
  assert.equal(kisa(k).length, 3);
});

test('gece bütün geçmiş yavaşça taranır, başka okuma sürerken bekler, sabah 07.30’da durur ve ertesi gece kaldığı yerden sürer', async () => {
  s.sureler = [sure(31, '2026-10-20', 60, 'Eski'), sure(31, '2025-03-05', 45, 'Çok eski'), ...Array.from({ length: 130 }, () => sure(31, '2026-12-05', 1))];
  const k = await kur({ saat: { simdi: an(BUGUN, '07:28') } }), dakika = async () => {
    k.times.tick();
    await k.bitsin();
    // Gece okuması ekranda meşgul görünmez, bittiği isteklerin durulmasından anlaşılır.
    for (let ayni = 0, son = -1; ayni < 8; ayni = s.istekler.length === son ? ayni + 1 : 0, son = s.istekler.length) await new Promise((r) => setTimeout(r, 1));
    k.saat.simdi += DAKIKA;
  };
  await dakika();
  s.istekler.length = 0;
  k.sessiz.evet = false;
  await dakika();
  assert.deepEqual(okunan(), []);
  k.sessiz.evet = true;
  k.saat.simdi = an(BUGUN, '07:29');
  await dakika();
  // Yüzden çok kayıt iki sayfadır, arasında en az beş saniye durulur.
  assert.deepEqual([okunan(), k.durus.bekleme.filter((ms) => ms >= 5000).length], [['2026-11-24…2026-12-26', '2026-11-24…2026-12-26'], 1]);
  for (let i = 0; i < 20; i++) await dakika();
  assert.equal(okunan().length, 2, '07.30’dan sonra yeni parça başlamaz');
  s.istekler.length = 0;
  k.saat.simdi = an('2026-12-26', '02:00');
  await dakika();
  assert.deepEqual(okunan(), ['2026-12-12…2026-12-27'], 'gece de önce son iki hafta');
  await dakika();
  assert.equal(okunan()[1], '2026-10-24…2026-11-25', 'kaldığı yerden');
  for (let i = 0; i < 60; i++) await dakika();
  const hepsi = okunan(), kacta = s.istekler.length;
  assert.ok(hepsi.some((x) => x.startsWith('1999-12-31')), 'ilk güne kadar gidildi');
  assert.ok(kacta < 45, `boş yıllar büyük aralıklarla geçilir: ${kacta}`);
  assert.deepEqual(kisa(k).slice(0, 2), [['Çok eski', 45, 'done', null], ['Eski', 60, 'done', null]]);
  s.istekler.length = 0;
  k.saat.simdi = an('2026-12-26', '05:00');
  await dakika();
  await dakika();
  assert.deepEqual(okunan(), ['2026-12-12…2026-12-27'], 'gecede tek tur');
});

test('gece taraması kullanıcının seçtiği dönemi bekletmez', async () => {
  s.sureler = Array.from({ length: 250 }, () => sure(31, '2026-12-01', 1));
  const k = await kur({ saat: { simdi: an(BUGUN, '03:00') } });
  k.times.tick();
  await k.bitsin();
  s.istekler.length = 0;
  k.durus.araya = () => { k.durus.araya = null; k.times.look('2026-07-01', '2026-07-31'); };
  k.times.tick();
  await k.bitsin();
  for (let i = 0; i < 20 && okunan().length < 2; i++) await k.bitsin();
  assert.deepEqual(okunan().slice(0, 2), ['2026-11-24…2026-12-26', '2026-06-30…2026-08-01'], 'ikinci sayfa yerine seçilen dönem');
});

test('eksik okuma, yetki ve kesinti: günlük değişmez, nedeni yazar, sunucunun istediği kadar beklenir', async () => {
  const k = await kur(), bir = [sure(31, '2026-12-22', 30, 'Test')];
  k.yaz('2026-12-22', 'Test', 30, 31, true);
  const once = JSON.stringify(k.records.own.state), dene = async () => { k.times.refresh('2026-12-12', BUGUN); await k.bitsin(); return k.times.view.problem; };
  s.sureler = [...bir, sure(31, '2026-12-21', 60, '', { gizli: true })];
  assert.match((await dene())!, /göstermedi, bu dönem karşılaştırılmadı/);
  s.sureler = [...bir, sure(32, '2026-12-20', 60, '', { bozuk: true })];
  assert.match((await dene())!, /göstermedi/);
  s.sureler = bir;
  for (const [yanit, neden] of [
    [graphql(200, { data: { timelogs: { pageInfo: { hasNextPage: true, endCursor: null }, nodes: [] } } }), /tamamını göndermedi/],
    [graphql(200, { data: { timelogs: { nodes: [] } } }), /süre kayıtlarını vermedi/],
    [graphql(200, { data: { timelogs: null }, errors: [{ message: "The resource that you are attempting to access does not exist or you don't have permission to perform this action" }] }), /göremiyor olabilir/],
    [graphql(403, { error: 'insufficient_scope' }), /okuma izni yok/], [graphql(502, 'x'), /yanıt vermiyor/], [graphql(404, '{}'), /GitLab 15\.0/],
  ] as const) {
    s.araya = yanit;
    assert.match((await dene())!, neden);
  }
  assert.equal(JSON.stringify(k.records.own.state), once);
  assert.deepEqual(k.times.view.covers, []);
  s.araya = (yol, yanit) => yol.startsWith('/api/graphql') && !!yanit.writeHead(429, { ...json, 'retry-after': '600' }).end('{}');
  assert.match((await dene())!, /bekletiyor/);
  s.araya = null;
  const kac = s.istekler.length;
  k.saat.simdi += 5 * DAKIKA;
  await dene();
  k.times.tick();
  await k.bitsin();
  assert.equal(s.istekler.length, kac, 'beklenirken istek gitmez');
  k.saat.simdi += 6 * DAKIKA;
  assert.equal(await dene(), null);
  assert.deepEqual(kisa(k), [['Test', 30, 'done', null]]);
});

test('GitLab 15.0 toplamı söylemez: bir kez denenir, sonra hiç sorulmaz', async () => {
  s.surum = '15.0';
  s.sureler = [sure(31, '2026-12-22', 90)];
  const k = await kur();
  k.times.refresh('2026-12-21', BUGUN);
  await k.bitsin();
  assert.deepEqual([kisa(k).length, okunan().length], [1, 2]);
  k.times.refresh('2026-12-21', BUGUN);
  await k.bitsin();
  assert.equal(okunan().length, 3);
});

test('bağlı değilken, anahtarın sahibi bilinmezken ve örnek verilerde istek gitmez', async () => {
  const hepsi = async (k: Awaited<ReturnType<typeof kur>>) => { k.times.tick(); k.times.enter(); k.times.look('2026-12-01', BUGUN); k.times.refresh('2026-12-01', BUGUN); await k.bitsin(); return okunan(); };
  assert.deepEqual(await hepsi(await kur({ bagli: false })), []);
  const adsiz = await kur({ anahtar: 'glpat-adsiz' });
  assert.deepEqual(await hepsi(adsiz), []);
  assert.match(adsiz.times.view.problem!, /kime ait/);
  const k = await kur();
  k.records.setDemo(true);
  assert.deepEqual([await hepsi(k), k.bell.view.items, k.send.mode], [[], [], 'off']);
});

test('hesap değişince, bağlantı kesilince ve yedekten dönünce yoldaki yanıt kullanılmaz', async () => {
  s.sureler = [sure(31, '2026-12-22', 90, 'Deniz’in'), sure(32, '2026-12-22', 30, 'Ahmet’in', { kim: 'ahmet' })];
  const k = await kur(), yedek = path.join(k.klasor, 'geri.db');
  k.records.own.backupTo(yedek);
  for (const degis of [() => k.git.leave(), () => { k.records.restore(yedek); return Promise.resolve(); }]) {
    const yolda = Promise.withResolvers<ServerResponse>();
    s.araya = (yol, yanit) => { if (yol.startsWith('/api/graphql')) yolda.resolve(yanit); return yol.startsWith('/api/graphql'); };
    k.times.refresh('2026-12-21', BUGUN);
    const yanit = await yolda.promise;
    await degis();
    s.araya = null;
    yanit.writeHead(200, json).end('{"data":{"timelogs":{"count":0,"pageInfo":{"hasNextPage":false,"endCursor":null},"nodes":[]}}}');
    await k.bitsin();
    assert.deepEqual([kisa(k), k.times.view.covers, k.times.view.problem], [[], [], null]);
    await k.git.connect(`${s.url}/ekip/isler/-/issues`, ANAHTAR);
  }
  k.times.refresh('2026-12-21', BUGUN);
  await k.bitsin();
  await k.git.connect(`${s.url}/ekip/isler/-/issues`, 'glpat-ahmet');
  assert.equal(k.times.view.covers.length, 1, 'yeni hesabın adı ilk okumada anlaşılır');
  k.times.refresh('2026-12-21', BUGUN);
  await k.bitsin();
  assert.deepEqual([kisa(k).map((x) => x[0]).sort(), k.times.view.scope, k.times.view.covers.length], [['Ahmet’in', 'Deniz’in'], 'ekip/isler|ahmet', 1]);
  assert.deepEqual(Object.values(k.records.own.state.timeLogs).map((t) => t.scope), ['ekip/isler|ahmet']);
});

const HEPSI = '1999-12-31…2026-12-26', yil = (adet: number) => Array.from({ length: adet }, (_, i) => sure(31, `${2024 + (i % 3)}-0${1 + (i % 9)}-1${i % 10}`, 30, `Çalışma ${i}`));

test('ilk kez: bütün geçmiş tek aralıkta alınır, bitmeden günlük değişmez, başka okuma ve gönderim başlamaz', async () => {
  s.sureler = yil(250);
  const k = await kur({ ilk: true }), id = k.yaz('2026-12-24', 'Bugünün işi', 60), gorulen: unknown[] = [];
  k.durus.araya = () => {
    gorulen.push([k.times.view.first, k.times.view.busy, kisa(k).length]);
    k.times.tick();
    k.times.enter();
    k.times.look('2026-11-02', '2026-11-08');
    k.times.refresh('2026-12-21', BUGUN);
    void assert.rejects(k.send.send(id), /ilk kez alınıyor/);
  };
  k.times.tick();
  await k.bitsin();
  assert.deepEqual(okunan(), [HEPSI, HEPSI, HEPSI]);
  assert.deepEqual(gorulen, [[{ read: 100, total: 250 }, true, 1], [{ read: 200, total: 250 }, true, 1]]);
  assert.deepEqual([kisa(k).length, k.times.view.first, k.bell.view.items.map((x) => x.about), checkedAt(k.times.view.covers, '2000-01-01', BUGUN)], [251, null, ['250/0'], k.saat.simdi]);
  // Bir daha alınmaz: günlüğe girmek ve programı yeniden açmak yalnız son iki haftayı okur.
  k.durus.araya = null;
  s.istekler.length = 0;
  k.times.enter();
  await k.bitsin();
  const yeni = await kur({ klasor: k.klasor, saat: k.saat });
  yeni.times.tick();
  await yeni.bitsin();
  assert.ok(okunan().length && okunan().every((x) => x === SON14));
});

test('ilk alma yarıda kesilirse günlük değişmez, sonraki deneme kaldığı sayfadan sürer', async () => {
  s.sureler = yil(450);
  const k = await kur({ ilk: true });
  let sayfa = 0;
  s.araya = (yol, yanit) => yol.startsWith('/api/graphql') && ++sayfa === 4 && !!yanit.writeHead(502, json).end('x');
  k.times.tick();
  await k.bitsin();
  assert.deepEqual([okunan().length, kisa(k), k.times.view.first], [4, [], { read: 300, total: 450 }]);
  assert.match(k.times.view.problem!, /yanıt vermiyor/);
  await assert.rejects(k.send.send(k.yaz('2026-12-24', 'İş', 60)), /GitLab’daki sürelerin henüz alınamadı, gelince gönderebilirsin\. .*yanıt vermiyor/);
  k.times.tick();
  await k.bitsin();
  assert.equal(okunan().length, 4, 'hemen yeniden denenmez');
  k.saat.simdi += 5 * DAKIKA;
  k.times.tick();
  await k.bitsin();
  assert.deepEqual([okunan().length, kisa(k).length, k.times.view.problem, k.times.view.first], [6, 451, null, null]);
});

test('ilk almada görünmeyen kayıt öbürlerini bekletmez: yalnız onun dönemi dışarıda kalır, açılınca nedeni yazar', async () => {
  s.sureler = [sure(31, '2025-03-05', 45, 'Eski'), sure(31, '2026-12-22', 30, 'Yeni'), sure(31, '2026-05-10', 60, '', { gizli: true })];
  const k = await kur({ ilk: true });
  k.times.tick();
  await k.bitsin();
  assert.deepEqual([kisa(k).map((x) => x[0]), k.times.view.first, k.times.view.problem, s.enCok], [['Eski', 'Yeni'], null, null, 1]);
  assert.equal(checkedAt(k.times.view.covers, '2026-05-10', '2026-05-10'), null);
  assert.ok(okunan().length < 25, `${okunan().length} istek`);
  k.times.look('2026-05-01', '2026-05-31');
  await k.bitsin();
  assert.match(k.times.view.problem!, /göstermedi/);
});

test('başka hesaba geçince onun geçmişi de bir kez alınır, aynı hesaba yeniden bağlanınca alınmaz', async () => {
  s.sureler = [sure(31, '2025-03-05', 45, 'Deniz’in'), ...Array.from({ length: 150 }, () => sure(32, '2025-03-05', 1, 'Ahmet’in', { kim: 'ahmet' }))];
  const k = await kur({ ilk: true }), baglan = async (anahtar: string) => { await k.git.connect(`${s.url}/ekip/isler/-/issues`, anahtar); s.istekler.length = 0; k.times.tick(); await k.bitsin(); return okunan(); };
  k.times.tick();
  await k.bitsin();
  await k.git.leave();
  assert.deepEqual(await baglan(ANAHTAR), [SON14]);
  // Yeni hesap ilk okumada anlaşılır. O sırada günlüğe girmek ikinci bir alma başlatmaz.
  k.durus.araya = () => k.times.enter();
  assert.deepEqual(await baglan('glpat-ahmet'), [HEPSI, HEPSI]);
  assert.deepEqual(new Set(kisa(k).map((x) => x[0])), new Set(['Ahmet’in', 'Deniz’in']));
});
