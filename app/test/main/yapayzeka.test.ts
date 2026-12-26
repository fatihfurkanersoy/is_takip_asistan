import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Refusal } from '../../src/core/commands.ts';
import { DEFAULTS, withTexts } from '../../src/core/ai-prompts.ts';
import { diffStates } from '../../src/core/model.ts';
import { AiBook } from '../../src/main/ai-book.ts';
import { AiLink } from '../../src/main/ai-link.ts';
import type { Fetch } from '../../src/main/outside.ts';
import { Records } from '../../src/main/records.ts';
import { sahteModel } from '../sahte-model.ts';
import { an, bul, ornek, PZT } from '../core/yardim.ts';
import { bellek } from './kasa.ts';

const m = await sahteModel(), temizlik: (() => void)[] = [];
beforeEach(() => m.sifirla());
after(async () => {
  temizlik.forEach((is) => is());
  await m.kapat();
});
const itiraz = (parca: RegExp) => (e: unknown) => e instanceof Refusal && parca.test(e.message);
const DK = 60_000;
const SIRKET = 'https://yz.sirket.test';
/** Şirketteki sunucunun adı burada çözülmez, istekleri sahte sunucuya çevrilir. */
const sirketten: Fetch = (url, init) => fetch(url.replace(SIRKET, m.sunucu), init);

function kur({ kasa = bellek(), fetch }: { kasa?: ReturnType<typeof bellek>; fetch?: Fetch } = {}) {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-yz-')), saat = { simdi: an(PZT, '11:00') };
  const records = new Records(klasor, () => saat.simdi);
  records.own.external(diffStates(records.own.state, ornek()));
  const yz = new AiLink({ records, vault: kasa, now: () => saat.simdi, ...(fetch && { fetch }) });
  temizlik.push(() => { records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  const adim = (n: number) => {
    const t = bul(records.own.state, '40 A koruma testini yap');
    records.own.run({ type: 'step.done', id: t.id, step: t.steps[1]!.items[n]!.id, done: true });
  };
  return { records, yz, saat, adim, kasa, klasor };
}
const cumleler = (r: Records) => Object.values(r.own.state.activities).filter((x) => x.kind === 'ai').map((x) => x.text);
const sorular = () => m.istekler.filter((x) => x.yol.endsWith('/chat/completions'));
/** Yalnız proje durumu sorulsun. */
const yalnizDurum = (r: Records) => r.saveSettings({ ai: { status: true, day: false, tasks: false } });

test('kapalıyken hiçbir istek gönderilmez', async () => {
  const { yz, adim, saat } = kur();
  adim(0); adim(1);
  saat.simdi += 60 * DK;
  await yz.tick();
  await yz.run();
  assert.deepEqual(m.istekler, []);
});

test('bağlanınca modeller listelenir, sohbet modeli olmayanlar seçilmez', async () => {
  const { records, yz } = kur();
  assert.deepEqual(await yz.connect(m.url), ['kucuk:4b']);
  assert.deepEqual([records.settings.ai.on, records.settings.ai.url, records.settings.ai.model], [true, m.url, 'kucuk:4b']);
  m.modeller = [];
  await assert.rejects(yz.connect(m.url), itiraz(/model yok/));
  await assert.rejects(yz.connect('http://127.0.0.1:9/v1'), itiraz(/ulaşılamadı/));
});

test('şirketin sunucusundaki adres kabul edilir, uzantısı eksikse bulunur', async () => {
  const { records, yz, adim } = kur({ fetch: sirketten });
  m.kok = '/llll/v1';
  assert.deepEqual(await yz.connect(`${SIRKET}/llll`), ['kucuk:4b']);
  assert.deepEqual([records.settings.ai.on, records.settings.ai.url], [true, `${SIRKET}/llll/v1`]);
  assert.deepEqual(m.istekler.map((x) => [x.yontem, x.yol]), [['GET', '/llll/models'], ['GET', '/llll/v1/models']]);
  yalnizDurum(records);
  adim(0); adim(1);
  await yz.run();
  assert.deepEqual([cumleler(records), yz.status.problem], [['Sınır doğrulandı.'], null]);
});

test('sohbet sayfasının adresi yapıştırılırsa sayfa değil API’si bulunur', async () => {
  const { records, yz } = kur({ fetch: sirketten });
  m.kok = '/api';
  // Açık bir sohbet arayüzü, bilmediği her yola kendi sayfasını döndürür.
  m.araya = (_, yanit, yol) => !yol.startsWith('/api/') && !!yanit.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Sohbet</title>');
  await yz.connect(`${SIRKET}/c/3f2a`);
  assert.equal(records.settings.ai.url, `${SIRKET}/api`);
});

test('anahtar isteyen sunucuda anahtar başlıkta gider, kayıtlara ve ayarlara yazılmaz', async () => {
  const ANAHTAR = 'sk-deneme-123', { records, yz, adim, kasa, klasor } = kur({ fetch: sirketten });
  m.kok = '/llll/v1';
  m.anahtar = ANAHTAR;
  await assert.rejects(yz.connect(`${SIRKET}/llll`), itiraz(/erişim anahtarı istiyor/));
  await assert.rejects(yz.connect(`${SIRKET}/llll`, 'yanlis'), itiraz(/anahtarı geçersiz/));
  assert.deepEqual([records.settings.ai.on, kasa.icerik], [false, null], 'başarısız deneme iz bırakmaz');
  await yz.connect(`${SIRKET}/llll`, ` ${ANAHTAR} `);
  yalnizDurum(records);
  adim(0); adim(1);
  await yz.run();
  assert.deepEqual(cumleler(records), ['Sınır doğrulandı.']);
  assert.ok(m.istekler.every((x) => !x.yol.includes(ANAHTAR)));
  assert.ok(kasa.icerik!.includes(ANAHTAR));
  records.own.backupTo(path.join(klasor, 'y.db'));
  for (const ad of fs.readdirSync(klasor)) {
    const yol = path.join(klasor, ad);
    if (fs.statSync(yol).isFile()) assert.ok(!fs.readFileSync(yol).includes(ANAHTAR), ad);
  }
  assert.ok(!JSON.stringify([yz.status, records.settings]).includes(ANAHTAR));
});

test('kayıtlı anahtar yeniden açılınca kullanılır, başka sunucuya gönderilmez', async () => {
  const { records, yz, kasa, saat } = kur({ fetch: sirketten }), oteki = await sahteModel();
  try {
    m.anahtar = 'sk-1';
    await yz.connect(`${SIRKET}/v1`, 'sk-1');
    const yeni = new AiLink({ records, vault: kasa, now: () => saat.simdi, fetch: sirketten });
    assert.deepEqual(await yeni.models(), ['kucuk:4b']);
    await yeni.connect(`${SIRKET}/v1`);
    await yeni.connect(oteki.url);
    assert.ok(oteki.istekler.length && oteki.istekler.every((x) => x.yetki === undefined));
  } finally {
    await oteki.kapat();
  }
});

test('anahtarın süresi dolunca bağlantı formu geri gelir', async () => {
  const { records, yz, adim } = kur({ fetch: sirketten });
  m.anahtar = 'sk-1';
  await yz.connect(`${SIRKET}/v1`, 'sk-1');
  yalnizDurum(records);
  assert.equal(yz.status.ready, true);
  m.anahtar = 'sk-2';
  adim(0); adim(1);
  await yz.run();
  assert.deepEqual([yz.status.ready, yz.status.problem], [false, 'Erişim anahtarı geçersiz ya da süresi dolmuş.']);
  await yz.connect(`${SIRKET}/v1`, 'sk-2');
  assert.deepEqual([yz.status.ready, yz.status.problem], [true, null]);
});

test('yönlendirme izlenmez, kayıtlar yalnız yazılan sunucuya gider', async () => {
  const { records, yz } = kur({ fetch: sirketten }), oteki = await sahteModel();
  try {
    m.araya = (_, yanit, yol) => !!yanit.writeHead(302, { location: oteki.sunucu + yol }).end();
    await assert.rejects(yz.connect(`${SIRKET}/llll`), itiraz(/yönlendiriyor/));
    assert.deepEqual([oteki.istekler, records.settings.ai.on], [[], false]);
  } finally {
    await oteki.kapat();
  }
});

test('model listesi vermeyen sunucuda adı yazılan model doğrudan denenir', async () => {
  const { records, yz } = kur({ fetch: sirketten });
  Object.assign(m, { kok: '/llll/v1', modeller: null });
  assert.equal(await yz.connect(`${SIRKET}/llll`), null, 'model adı sorulmalı');
  assert.equal(records.settings.ai.on, false);
  assert.deepEqual(await yz.connect(`${SIRKET}/llll`, '', 'sirket-modeli'), ['sirket-modeli']);
  assert.deepEqual([records.settings.ai.url, records.settings.ai.model], [`${SIRKET}/llll/v1`, 'sirket-modeli']);
  assert.equal(sorular().at(-1)!.govde!.model, 'sirket-modeli');
  assert.deepEqual(await yz.models(), [], 'liste yoksa seçili model kalır');
});

test('ulaşılamayan sunucuda her yol ayrı ayrı denenmez', async () => {
  let deneme = 0;
  const { yz } = kur({ fetch: async () => { deneme++; throw TypeError('fetch failed', { cause: Error('getaddrinfo ENOTFOUND') }); } });
  await assert.rejects(yz.connect(`${SIRKET}/llll`), itiraz(/ulaşılamadı/));
  assert.equal(deneme, 1);
  const { yz: sertifikasiz } = kur({ fetch: async () => { throw Error('net::ERR_CERT_AUTHORITY_INVALID'); } });
  await assert.rejects(sertifikasiz.connect(`${SIRKET}/llll`), itiraz(/sertifikası/));
  await assert.rejects(yz.connect('iki kelime'), itiraz(/adresini yapıştır/));
});

test('elle çalıştırınca özetlenecek bir şey yoksa da modelin yanıt verdiği sınanır', async () => {
  const { records, yz, saat } = kur();
  await yz.connect(m.url);
  yalnizDurum(records);
  await yz.run();
  assert.equal(sorular().length, 0, 'kendiliğinden sorulmaz');
  await yz.run(true);
  assert.deepEqual([sorular().length, yz.status.at, yz.status.problem], [1, saat.simdi, null]);
  assert.match(yz.status.note!, /yanıt veriyor/);
  assert.deepEqual(cumleler(records), []);
  m.araya = (_, yanit) => !!yanit.writeHead(500).end();
  await yz.run(true);
  assert.match(yz.status.problem!, /hata verdi \(500\)/);
});

test('bağlantı kesilince anahtar silinir, adres formda kalır', async () => {
  const { records, yz, kasa } = kur();
  await yz.connect(m.url, 'sk-1');
  assert.ok(kasa.icerik);
  await yz.leave();
  assert.deepEqual([kasa.icerik, records.settings.ai.on, records.settings.ai.url, yz.status.ready], [null, false, m.url, false]);
});

test('yeni hareketler tek cümle olur, aynı hareketler ikinci kez sorulmaz', async () => {
  const { records, yz, adim } = kur();
  await yz.connect(m.url);
  yalnizDurum(records);
  adim(0); adim(1);
  await yz.run();
  assert.deepEqual(cumleler(records), ['Sınır doğrulandı.']);
  assert.equal(sorular().length, 1);
  const { govde } = sorular()[0]!;
  assert.equal(govde!.model, 'kucuk:4b');
  assert.deepEqual(govde!.messages.map((x) => x.role), ['system', 'user']);
  assert.equal((govde!.response_format as { type: string }).type, 'json_schema');
  await yz.run();
  assert.equal(sorular().length, 1);
  assert.equal(records.own.history().filter((h) => /Sınır doğrulandı/.test(h.text)).length, 0);
});

test('kullanıcı işini sürdürürken beklenir, durulunca bir kez sorulur', async () => {
  const { records, yz, adim, saat } = kur();
  await yz.connect(m.url);
  yalnizDurum(records);
  const dk = async (n: number) => { saat.simdi += n * DK; await yz.tick(); return sorular().length; };
  adim(0); adim(1);
  assert.deepEqual([await dk(1), await dk(1), await dk(1)], [0, 0, 1]);
  adim(2);
  assert.deepEqual([await dk(5), await dk(20)], [1, 1], 'arka arkaya sorulmaz');
  assert.equal(await dk(10), 2);
});

test('biçim seçeneğini tanımayan sunucuya sade istek gönderilir', async () => {
  const { records, yz, adim } = kur();
  await yz.connect(m.url);
  yalnizDurum(records);
  m.araya = (govde, yanit) => !!govde?.response_format && !!yanit.writeHead(400).end('{}');
  m.cevap = () => '<think>Düşüneyim…</think>\nSınır doğrulandı, eğri kaldı. Umarım yardımcı olur!';
  adim(0); adim(1);
  await yz.run();
  assert.deepEqual(cumleler(records), ['Sınır doğrulandı, eğri kaldı.']);
});

test('model kapalıysa ya da saçmalarsa kayıtlar değişmez', async () => {
  const { records, yz, adim, saat } = kur();
  await yz.connect(m.url);
  yalnizDurum(records);
  adim(0); adim(1);
  m.araya = (_, yanit) => !!yanit.writeHead(500).end();
  await yz.run();
  assert.deepEqual([cumleler(records), yz.status.busy], [[], false]);
  assert.match(yz.status.problem!, /hata verdi \(500\)/);
  m.araya = null;
  m.cevap = () => '{"cumle":"Sınır 90 A olarak ölçüldü."}';
  saat.simdi += 60 * DK;
  await yz.tick();
  assert.deepEqual([cumleler(records), yz.status.problem], [[], null], 'uydurma sayı gösterilmez');
});

test('kapatınca yazdıkları silinir', async () => {
  const { records, yz, adim } = kur();
  await yz.connect(m.url);
  yalnizDurum(records);
  adim(0); adim(1);
  await yz.run();
  records.saveSettings({ ai: { on: false } });
  yz.apply();
  assert.deepEqual(Object.values(records.own.state.activities), []);
});

test('bağlantı denemesinin metni de düzenlenir; denemek hiçbir şey yazmaz', async () => {
  const { records, yz } = kur();
  await assert.rejects(yz.tryProbe('Merhaba de.'), itiraz(/yapay zekâyı bağla/));
  await yz.connect(m.url);
  records.saveSettings({ ai: { status: false, day: false, tasks: false } });
  m.istekler = [];
  await yz.run(true);
  assert.deepEqual(sorular()[0]!.govde!.messages, [{ role: 'user', content: 'Yalnız “tamam” yaz.' }]);
  m.cevap = () => ' Merhaba! ';
  const once = [structuredClone(records.own.state), records.settings.ai];
  assert.deepEqual((await yz.tryProbe('Merhaba de.')).lines, ['Merhaba!']);
  assert.deepEqual([sorular()[1]!.govde!.messages, records.own.state, records.settings.ai], [[{ role: 'user', content: 'Merhaba de.' }], ...once]);
  records.saveSettings({ ai: withTexts(records.settings.ai, 'probe', { start: '', own: 'Evet yaz.', end: '' }) });
  await yz.run(true);
  assert.equal(sorular()[2]!.govde!.messages[0]!.content, 'Evet yaz.');
});

test('modelin bilinen sınırına sığmayan özet gönderilmez, sığanlar yine sorulur; yanıt kalan yeri aşmaz', async () => {
  const { records, yz, adim } = kur();
  await yz.connect(m.url);
  records.saveSettings({ ai: { status: true, day: true, tasks: false, capacity: 2048, ...withTexts(records.settings.ai, 'day', { ...DEFAULTS.day, own: 'y'.repeat(3990), end: 'x'.repeat(3990) }) } });
  adim(0); adim(1);
  m.cevap = () => '{"cumle":"Sınır doğrulandı."}';
  m.istekler = [];
  await yz.run();
  assert.ok(sorular().length && sorular().every((x) => !x.govde!.messages[0]!.content.includes('yyy')), 'yalnız sığanlar gider');
  assert.deepEqual([cumleler(records).length > 0, yz.status.problem], [true, 'Bu istek modelin sınırına sığmıyor.']);
  for (const { govde } of sorular()) assert.ok((govde!.max_tokens as number) <= 2048 - Math.ceil((govde!.messages[0]!.content.length + govde!.messages[1]!.content.length) / 3), `${govde!.max_tokens}`);
});

// Nottan görev

function notluKur() {
  const kurulu = kur(), { own } = kurulu.records, p = Object.values(own.state.projects).find((x) => x.name === 'Motor ECU')!;
  const text = 'Karar: 250 kbit\nRapor cuma gününe kadar gönderilecek\nAhmet kabloyu değiştirecek';
  return { ...kurulu, own, not: own.run({ type: 'note.add', projectId: p.id, day: PZT, text }).created! };
}

test('özet beklenirken yedekten dönülürse gelen cümle dönülen kayıtlara yazılmaz', async () => {
  const { records, yz, adim, klasor } = kur(), dosya = path.join(klasor, 'elle.db'), geldi = Promise.withResolvers<() => void>();
  await yz.connect(m.url);
  yalnizDurum(records);
  records.own.backupTo(dosya);
  adim(0); adim(1);
  m.araya = (govde, yanit) => {
    geldi.resolve(() => yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { content: '{"cumle":"Sınır doğrulandı."}' } }] })));
    return !!govde;
  };
  const calisma = yz.run(), birak = await geldi.promise;
  records.restore(dosya);
  birak();
  await calisma;
  assert.deepEqual([cumleler(records), yz.status.busy, yz.status.problem], [[], false, null]);
  // Dönülen kayıtlarda yeni bir hareket olunca yine sorulur.
  m.araya = null;
  adim(0); adim(1);
  await yz.run();
  assert.deepEqual(cumleler(records), ['Sınır doğrulandı.']);
});

test('kapatılan bölümün yazdığı, silinen projeyle birlikte geri gelmez; açık bölümünki gelir', async () => {
  const { records, yz, adim } = kur(), { own } = records;
  await yz.connect(m.url);
  yalnizDurum(records);
  adim(0); adim(1);
  await yz.run();
  const { projectId } = bul(own.state, '40 A koruma testini yap'), sil = () => own.run({ type: 'project.remove', id: projectId! });
  sil();
  own.undo();
  assert.deepEqual(cumleler(records), ['Sınır doğrulandı.'], 'bölüm açıkken cümlesi de döner');
  sil();
  records.saveSettings({ ai: { status: false } });
  yz.apply();
  own.undo();
  assert.deepEqual([cumleler(records), !!own.state.projects[projectId!]], [[], true]);
  // Bütün bağlantı kesilince de böyledir.
  records.saveSettings({ ai: { status: true } });
  yz.apply();
  adim(2);
  await yz.run();
  assert.equal(cumleler(records).length, 1);
  sil();
  await yz.leave();
  own.undo();
  assert.deepEqual([cumleler(records), !!own.state.projects[projectId!]], [[], true]);
});

test('nottaki işler istenince modele sorulur, hiçbir kayıt değişmez', async () => {
  const { yz, own, not } = notluKur();
  await yz.connect(m.url);
  m.cevap = () => JSON.stringify({ isler: [{ is: 'Raporu gönder', satir: 2, kim: null }, { is: 'Kabloyu değiştir', satir: 3, kim: 'Ahmet' }] });
  const once = own.state, adaylar = await yz.tasksOf(not);
  assert.deepEqual(adaylar.map((x) => [x.title, x.due, x.who]), [['Raporu gönder', '2026-12-25', null], ['Kabloyu değiştir', null, 'Ahmet']]);
  assert.equal(own.state, once);
  assert.equal(sorular().length, 1);
  assert.match(sorular()[0]!.govde!.messages[1]!.content, /2\. Rapor cuma gününe kadar gönderilecek/);
});

test('nottan görev çıkarılamazsa nedeni söylenir', async () => {
  const { yz, not } = notluKur();
  await assert.rejects(yz.tasksOf(not), itiraz(/yapay zekâyı bağla/));
  assert.deepEqual(m.istekler, [], 'bağlı değilken istek gitmez');
  await yz.connect(m.url);
  m.cevap = () => 'Bu notta yapılacak iş göremedim.';
  await assert.rejects(yz.tasksOf(not), itiraz(/beklenen biçimde/));
  m.cevap = () => '{"isler":[]}';
  assert.deepEqual(await yz.tasksOf(not), []);
  await assert.rejects(yz.tasksOf('yok'), itiraz(/artık yok/));
  m.anahtar = 'gizli';
  await assert.rejects(yz.tasksOf(not), itiraz(/anahtarı istiyor/));
});

test('etiketlerden proje adı istenince modele yalnız etiketler ve proje adları gider, kayıt değişmez', async () => {
  const { yz, records } = kur(), etiketler = ['S3::Zirkon_ECU', 'S3::Test'];
  await assert.rejects(yz.nameLabels(etiketler), itiraz(/yapay zekâyı bağla/));
  assert.deepEqual(m.istekler, [], 'bağlı değilken istek gitmez');
  await yz.connect(m.url);
  m.cevap = () => '{"projeler":[{"no":1,"ad":"Zirkon ECU"},{"no":2,"ad":null}]}';
  const once = records.own.state;
  assert.deepEqual(await yz.nameLabels(etiketler), [{ label: 'S3::Zirkon_ECU', name: 'Zirkon ECU' }, { label: 'S3::Test', name: null }]);
  assert.equal(records.own.state, once);
  const [soru] = sorular(), metin = soru!.govde!.messages[1]!.content;
  assert.equal(metin, `Etiketler:\n1. S3::Zirkon_ECU\n2. S3::Test\nVar olan projeler:\n${Object.values(once.projects).map((p) => `- ${p.name}`).join('\n')}`);
  // İşlem geçmişinde ne olduğu yazar, etiketlerin kendisi yazmaz.
  const gecmis = JSON.stringify(records.own.getMeta('aiLog')), [satir] = new AiBook(records, () => an(PZT, '11:00')).log.rows;
  assert.deepEqual([satir?.job, satir?.place, satir?.end, satir?.records], ['projects', 'settings', 'ready', 2]);
  assert.ok(gecmis.length > 100 && !gecmis.includes('Zirkon'));
});

test('modelin yanıtı bozuksa nedeni söylenir, sonraki istek düşerse önce hazırlananlar kullanılır', async () => {
  const { yz } = kur(), cok = Array.from({ length: 50 }, (_, i) => `S3::Kart ${i}`);
  await yz.connect(m.url);
  m.cevap = () => 'Bunlar proje olabilir.';
  await assert.rejects(yz.nameLabels(['S3::Motor ECU']), itiraz(/beklenen biçimde/));
  m.cevap = () => (sorular().length < 3 ? '{"projeler":[{"no":1,"ad":"Kart 0"}]}' : 'bozuk');
  assert.deepEqual(await yz.nameLabels(cok), [{ label: 'S3::Kart 0', name: 'Kart 0' }]);
  assert.equal(sorular().length, 3);
  m.araya = (_, yanit) => !!yanit.writeHead(500).end();
  await assert.rejects(yz.nameLabels(cok), Refusal);
});
