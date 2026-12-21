import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Refusal } from '../../src/core/commands.ts';
import { diffStates } from '../../src/core/model.ts';
import { AiLink } from '../../src/main/ai-link.ts';
import { Records } from '../../src/main/records.ts';
import { sahteModel } from '../sahte-model.ts';
import { an, bul, ornek, PZT } from '../core/yardim.ts';

const m = await sahteModel(), temizlik: (() => void)[] = [];
beforeEach(() => Object.assign(m, { istekler: [], modeller: ['kucuk:4b', 'metin-embed'], cevap: () => '{"cumle":"Sınır doğrulandı."}', araya: null }));
after(async () => {
  temizlik.forEach((is) => is());
  await m.kapat();
});
const itiraz = (parca: RegExp) => (e: unknown) => e instanceof Refusal && parca.test(e.message);
const DK = 60_000;

function kur() {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-yz-')), saat = { simdi: an(PZT, '11:00') };
  const records = new Records(klasor, () => saat.simdi);
  records.own.external(diffStates(records.own.state, ornek()));
  const yz = new AiLink({ records, now: () => saat.simdi });
  temizlik.push(() => { records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  const adim = (n: number) => {
    const t = bul(records.own.state, '40 A koruma testini yap');
    records.own.run({ type: 'step.done', id: t.id, step: t.steps[1]!.items[n]!.id, done: true });
  };
  return { records, yz, saat, adim };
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

test('internetteki bir adres kabul edilmez', async () => {
  const { records, yz, adim } = kur();
  let gidilen = 0;
  const kacak = new AiLink({ records, now: () => an(PZT, '12:00'), fetch: async () => { gidilen++; throw Error('gidilmemeli'); } });
  await assert.rejects(kacak.connect('https://api.ornek.com/v1'), itiraz(/yerel ağdaki/));
  adim(0); adim(1);
  records.saveSettings({ ai: { on: true, url: 'https://api.ornek.com/v1', model: 'x' } });
  await kacak.run();
  assert.equal(gidilen, 0);
  assert.match(kacak.status.problem!, /yerel ağdaki/);
  assert.equal(yz.status.problem, null);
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
  assert.match(yz.status.problem!, /yanıt vermedi/);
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
