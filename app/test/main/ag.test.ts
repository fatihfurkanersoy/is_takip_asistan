// Deneme ağının kendisi: bilerek tutulan istek saati durdurmaz, bitenin yanıtı bellekte kalmaz.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ServerResponse } from 'node:http';
import { denemeAgi, tutulanlar } from '../ag.ts';
import { gelene, olana } from '../bekle.ts';
import { sahteModel } from '../sahte-model.ts';
import { elSaati } from './saat.ts';

const model = await sahteModel();
beforeEach(() => model.sifirla());
after(() => model.kapat());

/** Sunucunun yanıtlamadığı bir istek. */
async function tutulan() {
  const ag = denemeAgi(), duran: ServerResponse[] = [], iptal = new AbortController();
  model.araya = (_, yanit) => !!duran.push(yanit);
  const istek = ag.fetch(`${model.url}/models`, { signal: iptal.signal }).then((y) => y.text(), (e: Error) => e.name);
  await gelene(() => tutulanlar() === 1, 'istek sunucuya gelmedi');
  return { ...ag, yanit: duran[0]!, iptal, istek };
}

test('tutulan istek saati durdurmaz, yanıtlanınca yanıtın gelmesi beklenir', async () => {
  const { durul, yolda, yanit, istek } = await tutulan(), saat = elSaati(0, durul);
  await saat.ilerle(60_000);
  assert.deepEqual([saat.simdi, yolda.size, tutulanlar()], [60_000, 1, 1]);
  yanit.end('geç geldi');
  await durul();
  assert.equal(yolda.size, 0);
  assert.equal(await istek, 'geç geldi');
});

test('yanıtı biten, bağlantısı kopan ve iptal edilen istek bırakılır', async () => {
  const bitir: [string, (x: Awaited<ReturnType<typeof tutulan>>) => void, string][] = [
    ['bitti', (x) => x.yanit.end('tamam'), 'tamam'], ['koptu', (x) => x.yanit.destroy(), 'TypeError'], ['iptal edildi', (x) => x.iptal.abort(), 'AbortError'],
  ];
  for (const [ad, yap, sonuc] of bitir) {
    const x = await tutulan();
    yap(x);
    assert.equal(await x.istek, sonuc, ad);
    await gelene(() => tutulanlar() === 0, `${ad}: yanıt bırakılmadı`);
    await x.durul();
    assert.equal(x.yolda.size, 0, ad);
  }
});

test('hemen yanıtlanan ve başka ağdan gelen istek hiç tutulmaz', async () => {
  const { fetch } = denemeAgi(), sayi: number[] = [];
  model.araya = (_, yanit) => { queueMicrotask(() => sayi.push(tutulanlar())); return !!yanit.end('hemen'); };
  assert.equal(await (await fetch(`${model.url}/models`, {})).text(), 'hemen');
  let gec!: ServerResponse;
  model.araya = (_, yanit) => { queueMicrotask(() => sayi.push(tutulanlar())); return !!(gec = yanit); };
  const disaridan = globalThis.fetch(`${model.url}/models`);
  await gelene(() => sayi.length === 2, 'istek sunucuya gelmedi');
  gec.end();
  await (await disaridan).text();
  assert.deepEqual(sayi, [0, 0]);
});

test('gelmeyen olay bekletmez, adıyla söylenir', async () => {
  await assert.rejects(olana(() => false, 'eski hesabın isteği gelmedi', 10, 2), /eski hesabın isteği gelmedi/);
});
