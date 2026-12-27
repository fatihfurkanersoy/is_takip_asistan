import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Refusal } from '../../src/core/commands.ts';
import type { Fetch } from '../../src/main/outside.ts';
import { Records } from '../../src/main/records.ts';
import { RocketLink } from '../../src/main/rocket-link.ts';
import { gelene } from '../bekle.ts';
import { JETON, KULLANICI, sahteMesaj, sahteRocket } from '../sahte-rocket.ts';
import { an, PZT } from '../core/yardim.ts';
import { bellek } from './kasa.ts';

const r = await sahteRocket(), acik = new Set<Records>(), klasorler = new Set<string>();
beforeEach(() => r.sifirla());
after(async () => {
  await r.kapat();
  for (const x of acik) x.close();
  for (const x of klasorler) fs.rmSync(x, { recursive: true, force: true });
});
const itiraz = (parca: RegExp) => (e: unknown) => e instanceof Refusal && parca.test(e.message);
const DK = 60_000;

function kur({ kasa = bellek(), klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-rc-')), fetch }: { kasa?: ReturnType<typeof bellek>; klasor?: string; fetch?: Fetch } = {}) {
  const saat = { simdi: an(PZT, '11:00') }, records = new Records(klasor, () => saat.simdi), { own } = records;
  const rc = new RocketLink({ records, vault: kasa, now: () => saat.simdi, ...(fetch && { fetch }) });
  acik.add(records);
  klasorler.add(klasor);
  const projectId = Object.keys(own.state.projects)[0] ?? own.run({ type: 'project.add', name: 'Motor ECU', color: '#ff7a6b', icon: 'chip' }).created!;
  const sakla = (ref: string) => own.run({ type: 'message.add', projectId, text: '', author: '', day: PZT, ref }).created!;
  /** Kendiliğinden başlayan okuma bitene kadar bekler. */
  const dolsun = async (id: string) => { for (let i = 0; i < 100 && !own.state.messages[id]!.text; i++) await new Promise((x) => setTimeout(x, 10)); return own.state.messages[id]!; };
  return { records, own, rc, saat, kasa, klasor, sakla, dolsun };
}
const okunan = () => r.istekler.filter((x) => x.yol.includes('chat.getMessage')).length;

test('bağlı değilken bağlantı saklanır, hiçbir istek gitmez', async () => {
  const { rc, own, sakla } = kur(), id = sakla(r.bag('mesaj1'));
  await rc.tick();
  assert.deepEqual([own.state.messages[id]!.text, r.istekler], ['', []]);
});

test('bağlanınca bekleyen mesajların metni, gönderen ve günü dolar', async () => {
  const { records, own, rc, sakla, dolsun, kasa } = kur(), id = sakla(r.bag('mesaj1'));
  r.mesajlar.mesaj1 = sahteMesaj('mesaj1', 'Test düzeneği hazır.');
  await rc.connect(r.bag('mesaj1'), ` ${KULLANICI} `, JETON);
  const m = await dolsun(id);
  assert.deepEqual([m.text, m.author, m.day], ['Test düzeneği hazır.', 'Ahmet Yılmaz', '2026-12-18']);
  assert.deepEqual(records.settings.rocket, { on: true, url: r.url, name: 'deneme' });
  assert.deepEqual([rc.status.ready, rc.status.problem], [true, null]);
  assert.ok(kasa.icerik!.includes(JETON));
  assert.ok(!JSON.stringify([records.settings, own.state]).includes(JETON), 'anahtar kayıtlara girmez');
  assert.equal(own.history().filter((x) => /Mesaj/.test(x.text)).length, 1, 'okunan metin geçmişe ayrı satır yazmaz');
  own.undo();
  assert.equal(own.state.messages[id], undefined, 'saklama tek adımda geri alınır');
});

test('bağlıyken yapıştırılan mesaj beklemeden okunur, yalnız GET gider', async () => {
  const { rc, sakla, dolsun } = kur();
  await rc.connect(r.url, KULLANICI, JETON);
  r.mesajlar.mesaj2 = sahteMesaj('mesaj2', 'Yarın 10’da başlıyoruz.');
  assert.equal((await dolsun(sakla(r.bag('mesaj2', 'direct/abc')))).text, 'Yarın 10’da başlıyoruz.');
  assert.deepEqual([...new Set(r.istekler.map((x) => x.yontem))], ['GET']);
  assert.equal(okunan(), 1);
});

test('anahtar başka sunucunun mesajına gönderilmez', async () => {
  const { rc, own, sakla } = kur();
  await rc.connect(r.url, KULLANICI, JETON);
  const id = sakla('https://baska.test/channel/genel?msg=mesaj9');
  await rc.read();
  assert.deepEqual([own.state.messages[id]!.text, okunan()], ['', 0]);
});

test('silinmiş mesaj ötekileri durdurmaz ve durmadan sorulmaz', async () => {
  const { rc, own, sakla, dolsun } = kur();
  await rc.connect(r.url, KULLANICI, JETON);
  const yok = sakla(r.bag('silinmis')), var_ = sakla(r.bag('duran'));
  r.mesajlar.duran = sahteMesaj('duran', 'Buradayım');
  await rc.read();
  assert.equal((await dolsun(var_)).text, 'Buradayım');
  assert.equal(own.state.messages[yok]!.text, '');
  assert.match(rc.status.note!, /silinmiş ya da o odaya erişimin yok/);
  const once = okunan();
  await rc.tick();
  assert.equal(okunan(), once, 'hemen yeniden sorulmaz');
  r.mesajlar.silinmis = sahteMesaj('silinmis', 'Geri geldi');
  await rc.read();
  assert.equal(own.state.messages[yok]!.text, 'Geri geldi', '“Yeniden dene” beklemez');
  assert.equal(rc.status.note, null);
});

test('ağ yokken saklanan mesaj ağ gelince okunur', async () => {
  let kesik = false;
  const { rc, own, sakla, saat } = kur({ fetch: (url, init) => (kesik ? Promise.reject(new TypeError('fetch failed')) : fetch(url, init)) });
  await rc.connect(r.url, KULLANICI, JETON);
  kesik = true;
  const id = sakla(r.bag('mesaj3'));
  r.mesajlar.mesaj3 = sahteMesaj('mesaj3', 'Geç gelen');
  await rc.read();
  assert.match(rc.status.problem!, /ulaşılamadı/);
  kesik = false;
  saat.simdi += 11 * DK;
  await rc.tick();
  assert.deepEqual([own.state.messages[id]!.text, rc.status.problem], ['Geç gelen', null]);
});

test('yanlış anahtar, yanlış adres ve yönlendirme açıkça söylenir', async () => {
  const { rc, records } = kur();
  await assert.rejects(rc.connect('', KULLANICI, JETON), itiraz(/adresini yapıştır/));
  await assert.rejects(rc.connect(r.url, '', JETON), itiraz(/kullanıcı kimliğini/));
  await assert.rejects(rc.connect(r.url, KULLANICI, 'yanlis'), itiraz(/kimliği ya da anahtar/));
  await assert.rejects(rc.connect(r.url, KULLANICI, 'boşluklu anahtar'), itiraz(/kimliği ya da anahtar/));
  await assert.rejects(rc.connect('http://127.0.0.1:9', KULLANICI, JETON), itiraz(/ulaşılamadı/));
  r.araya = (_, y) => { y.writeHead(302, { location: 'https://giris.test' }); y.end(); return true; };
  await assert.rejects(rc.connect(r.url, KULLANICI, JETON), itiraz(/yönlendiriyor/));
  r.araya = (_, y) => { y.writeHead(200, { 'content-type': 'text/html' }); y.end('<!DOCTYPE html>'); return true; };
  await assert.rejects(rc.connect(r.url, KULLANICI, JETON), itiraz(/Rocket\.Chat bulunamadı/));
  assert.equal(records.settings.rocket.on, false);
});

test('anahtar yeniden açılışta kasadan gelir, bağlantı kesilince silinir', async () => {
  const ilk = kur();
  await ilk.rc.connect(r.url, KULLANICI, JETON);
  ilk.records.close();
  acik.delete(ilk.records);
  const { rc, own, records, sakla, dolsun, kasa } = kur({ kasa: ilk.kasa, klasor: ilk.klasor });
  await rc.tick();
  assert.equal(rc.status.ready, true);
  r.mesajlar.mesaj4 = sahteMesaj('mesaj4', 'Açılışta');
  const id = sakla(r.bag('mesaj4'));
  await dolsun(id);
  await rc.leave();
  assert.deepEqual([kasa.icerik, records.settings.rocket.on, rc.status.ready], [null, false, false]);
  assert.equal(own.state.messages[id]!.text, 'Açılışta', 'saklanan mesaj kalır');
});

test('silinen anahtar yeniden istenir', async () => {
  const { rc, sakla } = kur();
  await rc.connect(r.url, KULLANICI, JETON);
  r.araya = (_, y) => { y.writeHead(401, { 'content-type': 'application/json' }); y.end('{"status":"error"}'); return true; };
  sakla(r.bag('mesaj5'));
  await rc.read();
  assert.deepEqual([rc.status.ready, /Yeniden bağlan/.test(rc.status.problem!)], [false, true]);
});

test('sunucu bekletirse kalan mesajlar bir dakika sonra okunur', async () => {
  const { rc, own, sakla, saat } = kur();
  for (const id of ['mesaj6', 'mesaj7', 'mesaj8']) r.mesajlar[id] = sahteMesaj(id, `${id} geldi`);
  const idler = ['mesaj6', 'mesaj7', 'mesaj8'].map((id) => sakla(r.bag(id)));
  const dolu = () => idler.filter((id) => own.state.messages[id]!.text).length;
  let hak = 1;
  r.araya = (yol, y) => { if (!yol.includes('getMessage') || hak-- > 0) return false; y.writeHead(429, { 'content-type': 'application/json' }); y.end('{"success":false}'); return true; };
  await rc.connect(r.url, KULLANICI, JETON);
  assert.deepEqual([dolu(), /istek sınırı doldu/.test(rc.status.problem!)], [1, true]);
  r.araya = null;
  await rc.tick();
  assert.equal(dolu(), 1, 'hemen yeniden sorulmaz');
  saat.simdi += DK;
  await rc.tick();
  assert.deepEqual([dolu(), rc.status.problem], [3, null]);
});

test('okurken eklenen mesaj da okunur, bağlantı kesilirse gelen yanıt atılır', async () => {
  const { rc, own, sakla } = kur(), tut: (() => void)[] = [];
  await rc.connect(r.url, KULLANICI, JETON);
  for (const id of ['mesaja', 'mesajb', 'mesajc']) r.mesajlar[id] = sahteMesaj(id, `${id} geldi`);
  const tutulsun = (id: string) => (r.araya = (yol, y) => {
    if (!yol.includes(id)) return false;
    tut.push(() => { y.writeHead(200, { 'content-type': 'application/json' }); y.end(JSON.stringify({ success: true, message: r.mesajlar[id] })); });
    return true;
  });
  /** Mesajı saklar, sunucu onun isteğini alana kadar bekler. */
  const oku = async (ad: string) => { tutulsun(ad); const id = sakla(r.bag(ad)); await gelene(() => tut.length > 0, `${ad} isteği sunucuya gelmedi`); return id; };
  try {
    const ilk = await oku('mesaja'), ikinci = sakla(r.bag('mesajb')), is = rc.read();
    tut.pop()!();
    await is;
    assert.deepEqual([ilk, ikinci].map((id) => own.state.messages[id]!.text), ['mesaja geldi', 'mesajb geldi']);
    const son = await oku('mesajc'), kes = rc.leave();
    tut.pop()!();
    await kes;
    assert.deepEqual([own.state.messages[son]!.text, rc.status.ready], ['', false]);
  } finally {
    // Deneme düşse de tutulan yanıtlar verilir.
    for (const ver of tut) ver();
  }
});

test('yedekten dönünce okunamamış mesaj yeniden sorulur, önceki bağlantının durumu kalmaz', async () => {
  const { records, rc, own, sakla, klasor } = kur(), yol = (ad: string) => path.join(klasor, `${ad}.db`);
  own.backupTo(yol('bağsız'));
  await rc.connect(r.url, KULLANICI, JETON);
  const id = sakla(r.bag('mesaj9'));
  await rc.tick();
  own.backupTo(yol('bağlı'));
  assert.match(rc.status.note!, /1 mesaj okunamadı/);
  r.mesajlar.mesaj9 = sahteMesaj('mesaj9', 'Artık okunuyor');
  await rc.tick();
  assert.equal(own.state.messages[id]!.text, '', 'kendiliğinden yeniden sorulmaz');
  records.restore(yol('bağlı'));
  await rc.tick();
  assert.deepEqual([own.state.messages[id]!.text, rc.status.ready, rc.status.note], ['Artık okunuyor', true, null]);
  records.restore(yol('bağsız'));
  await rc.tick();
  assert.deepEqual([own.state.messages[id], rc.status.ready], [undefined, false]);
});

test('anahtar saklanamazsa söylenir', async () => {
  const kasa = { ...bellek(), save: async () => false }, { rc } = kur({ kasa });
  await rc.connect(r.url, KULLANICI, JETON);
  assert.match(rc.status.note!, /saklanamadı/);
});

test('anahtarı olmayan bilgisayarda sunucuya gidilmez, anahtar bir kez istenir', async () => {
  const { records, rc, sakla } = kur();
  records.saveSettings({ rocket: { on: true, url: r.url, name: 'deneme' } });
  sakla(r.bag('mesajd'));
  await rc.tick();
  assert.deepEqual([rc.status.ready, /anahtarı yaz/.test(rc.status.problem!), r.istekler], [false, true, []]);
  const once = rc.status;
  records.own.run({ type: 'project.add', name: 'Pompa', color: '#84baff', icon: 'gauge' });
  await rc.tick();
  assert.equal(rc.status, once, 'her değişiklikte kasaya yeniden bakılmaz');
});
