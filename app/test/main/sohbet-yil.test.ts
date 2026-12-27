// Bir yıllık arşiv: günde 100 mesajla 36.500. Sınırlar yavaş bilgisayar için geniştir, ölçülen süre belgededir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { noQuery } from '../../src/core/chat/types.ts';
import { accountOf, archiveFile, archiveKey, ChatArchive, newSync } from '../../src/main/chat-archive.ts';
import { KULLANICI, sahteRocket } from '../sahte-rocket.ts';
import { bellek } from './kasa.ts';
import { masa } from './sohbet-masa.ts';
import { BASLANGIC, DK, GUN, klasorAc } from './sohbet.ts';

const N = 36_500, ODA = 60, SOZ = 'motor sıcaklık ölçüm fren batarya telemetri rapor araç test sonuç kayıt sensör kart yazılım sürüm güncel hata düzeltme akım gerilim'.split(' ');
test('36.500 mesajlık arşiv hızlı açılır, aranır ve büyümez; tepside bellekten çıkar', async () => {
  const r = await sahteRocket(), klasor = klasorAc(), kasa = bellek(), dosya = archiveFile(klasor, accountOf(r.url, KULLANICI)), ilk = BASLANGIC - 365 * GUN;
  const a = ChatArchive.open(dosya, await archiveKey(kasa, true));
  a.setMeta('start', { at: ilk, floor: ilk - 14 * GUN, url: r.url, user: KULLANICI, name: 'Deneme', username: 'deneme' });
  a.setMeta('course', { at: BASLANGIC, rooms: BASLANGIC, members: BASLANGIC, all: BASLANGIC });
  let x = 7;
  const zar = (n: number) => Math.floor(((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648) * n);
  for (let o = 0; o < ODA; o++) {
    r.odalar[`o${o}`] = { tur: 'c', ad: `oda-${o}`, guncel: BASLANGIC - 60 * DK };
    a.saveRoom({ id: `o${o}`, name: `oda-${o}`, kind: 'channel', people: [] }, { ...newSync(ilk, ilk, BASLANGIC, false), scan: null, done: BASLANGIC, stream: BASLANGIC, checked: BASLANGIC });
    a.save({ room: `o${o}`, reads: Array.from({ length: Math.ceil((N - o) / ODA) }, (_, k) => {
      const i = o + k * ODA, at = Math.round(ilk + (i / N) * 365 * GUN);
      return { post: { id: `m${i}`, room: `o${o}`, at, edited: at, root: null, from: `p${i % 40}`, text: `${Array.from({ length: 12 }, () => SOZ[zar(SOZ.length)]).join(' ')} no${i}`, mentions: [], files: i % 100 ? [] : [{ id: `f${i}`, name: `T${i}_olcum.pdf`, type: 'application/pdf', size: 9, path: null }], quotes: [] }, person: null, people: [] };
    }) });
  }
  assert.equal(a.stats.posts, N);
  a.close();
  const boy = fs.statSync(dosya).size, m = await masa(r, { klasor, kasa });
  assert.ok(boy < 25 * 1024 * 1024, `disk ${boy}`);
  await m.gecsin(2 * DK);
  const sure = async (soru: Partial<typeof noQuery>) => { const t = performance.now(), f = await m.chat.search({ ...noQuery, ...soru }, {}); return { n: f.total, ms: performance.now() - t }; };
  const soguk = await sure({ text: 'no36499' }), sicak = [await sure({ text: 'fren batarya' }), await sure({ text: 'T5000', file: 'pdf' }), await sure({ text: 'hiçbiryerde' }), await sure({ since: '2026-03-01', until: '2026-03-31' })];
  assert.deepEqual([soguk.n, sicak[1]!.n, sicak[2]!.n], [1, 1, 0]);
  assert.ok(sicak[0]!.n > 1000 && sicak[3]!.n > 3000 && sicak[3]!.n < 3200);
  assert.ok(soguk.ms < 5000 && sicak.every((s) => s.ms < 500), JSON.stringify([soguk, sicak]));
  const b = await m.chat.box();
  assert.ok(JSON.stringify(b).length < 300_000, 'özet arşivle büyümez');
  assert.ok(r.istekler.length < 10, 'eski mesajlar yeniden istenmez');
  // Tepsideyken bellekteki kopya bırakılır, sonraki arama yine eksiksizdir.
  m.durum.gorunur = false;
  await m.gecsin(12 * DK);
  assert.equal((await sure({ text: 'no12345' })).n, 1);
  await m.kapat();
  await r.kapat();
  fs.rmSync(klasor, { recursive: true, force: true });
});
