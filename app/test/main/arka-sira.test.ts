// Chat’in arka plan soruları: kullanıcının beklediği her şeyin arkasında durur, yarıda kalan soru kaybolmaz.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setImmediate as tur } from 'node:timers/promises';
import { LIMITS } from '../../src/core/assist-limits.ts';
import { AiBook } from '../../src/main/ai-book.ts';
import { AssistQueue, newSeat, type Lane, type Outcome, type Spec } from '../../src/main/assist-queue.ts';
import { Records } from '../../src/main/records.ts';
import { elSaati } from './saat.ts';
import { BASLANGIC, klasorAc } from './sohbet.ts';

const temizlik: (() => void)[] = [];
after(() => temizlik.forEach((is) => is()));

function kur() {
  const klasor = klasorAc(), durul = async () => { for (let i = 0; i < 10; i++) await tur(); }, saat = elSaati(BASLANGIC, durul), records = new Records(klasor, saat.now), gelen: string[] = [], acik: { ad: string; ver: (metin: string, kod?: number) => void }[] = [];
  temizlik.push(() => { records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  const kuyruk = new AssistQueue({
    book: new AiBook(records, saat.now), clock: saat, access: async () => ({ url: 'http://model.test/v1', key: null }) as never,
    fetch: (_, init) => new Promise((coz, reddet) => {
      const ad = (JSON.parse(String(init.body)) as { messages: { content: string }[] }).messages[1]!.content, sil = () => acik.splice(acik.findIndex((x) => x.ad === ad), 1);
      gelen.push(ad);
      init.signal?.addEventListener('abort', () => { sil(); reddet(new DOMException('kesildi', 'AbortError')); });
      acik.push({ ad, ver: (metin, kod = 200) => { sil(); coz(new Response(JSON.stringify({ choices: [{ message: { content: metin } }] }), { status: kod })); } });
    }),
  }, () => ({ url: 'http://model.test/v1', model: 'm' }) as never);
  const sonuc: Record<string, Outcome | null> = {}, spec = (ad: string): Spec => ({ key: ad, prompt: { system: 's', user: ad, schema: {} }, tokens: 10, check: (x) => x !== 'bozuk', row: { job: () => ({ job: 'chat', end: 'done', iid: null }), place: 'chat', parts: ['chat'], prompts: records.settings.ai.prompts, scanned: 0, sent: 0, labels: 0, prefs: 0, shortened: false } as never });
  const sor = (ad: string, yer: Lane) => { const s = newSeat(); void kuyruk.request(spec(ad), s, yer).then((x) => { sonuc[ad] = x; }); return s; };
  return { kuyruk, saat, gelen, acik, sonuc, sor, durul, ver: async (metin = '{}', kod = 200) => { acik[0]!.ver(metin, kod); await durul(); } };
}

test('arka plan sorusu, kullanıcının ve yazarken sorulanın arkasında bekler', async () => {
  const k = kur();
  k.sor('kullanıcı 1', true); k.sor('arka 1', 'idle'); k.sor('arka 2', 'idle'); k.sor('kullanıcı 2', true); k.sor('yazarken', false);
  await k.durul();
  assert.deepEqual(k.gelen, ['kullanıcı 1']);
  await k.ver(); await k.ver();
  assert.deepEqual(k.gelen, ['kullanıcı 1', 'kullanıcı 2', 'yazarken']);
  await k.ver();
  assert.equal(k.gelen.at(-1), 'arka 1');
  await k.ver();
  assert.equal(k.gelen.length, 4, 'iki arka plan sorusu arasında durulur');
  await k.saat.ilerle(LIMITS.idleGap);
  assert.equal(k.gelen.at(-1), 'arka 2');
});
test('süren arka plan sorusu yerini bırakır, sonra yeniden sorulur ve yanıtı gelir', async () => {
  const k = kur();
  k.sor('arka', 'idle');
  await k.durul();
  k.sor('kullanıcı', true);
  await k.durul();
  assert.deepEqual([k.gelen, k.acik.map((x) => x.ad), 'arka' in k.sonuc], [['arka', 'kullanıcı'], ['kullanıcı'], false]);
  await k.ver();
  await k.saat.ilerle(LIMITS.idleGap);
  await k.ver('{"a":1}');
  assert.deepEqual([k.gelen, k.sonuc.arka!.text], [['arka', 'kullanıcı', 'arka'], '{"a":1}']);
});
test('arka plan sorusunun hatası kullanıcının isteğini bekletmez, kendisi bekler', async () => {
  const k = kur();
  k.sor('arka 1', 'idle');
  await k.durul();
  await k.ver('', 503);
  assert.match(k.sonuc['arka 1']!.problem!, /hata verdi/);
  k.sor('arka 2', 'idle');
  await k.durul();
  assert.equal(k.sonuc['arka 2'], null, 'dinlenirken arka planda sorulmaz');
  k.sor('kullanıcı', true);
  await k.durul();
  assert.equal(k.gelen.at(-1), 'kullanıcı');
});
test('uzun arka plan yanıtı yazarken sorma hızını yavaşlatmaz, metni bellekte tutulmaz', async () => {
  const k = kur();
  k.sor('hızlı', true);
  await k.durul();
  await k.ver();
  k.sor('arka', 'idle');
  await k.durul();
  await k.saat.ilerle(20_000);
  await k.ver();
  assert.equal(k.kuyruk.answer('arka'), null);
  k.sor('yazarken 1', false);
  await k.durul();
  await k.ver();
  k.sor('yazarken 2', false);
  await k.saat.ilerle(LIMITS.pace.fast.gap);
  assert.equal(k.gelen.at(-1), 'yazarken 2');
});
test('Chat kapanınca bekleyen soru gitmez, süren kesilir', async () => {
  const k = kur(), a = k.sor('arka 1', 'idle'), b = k.sor('arka 2', 'idle');
  await k.durul();
  a.leave(true); b.leave(true);
  await k.durul();
  await k.saat.ilerle(60_000);
  assert.deepEqual([k.gelen, k.acik.length, k.sonuc], [['arka 1'], 0, { 'arka 1': null, 'arka 2': null }]);
});
