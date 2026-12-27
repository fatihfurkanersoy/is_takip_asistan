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
  assert.equal(donem('v3.8 paketi'), null);
  assert.equal(donem('T-38 fren raporu'), null);
});
test('belgedeki sorular görünür koşullara çevrilir', () => {
  const a = sor('Bugün Ece’nin gönderdiği son filo raporu hangisiydi?');
  assert.deepEqual([a.query.from, a.query.text, a.query.file, a.query.since, a.query.until, a.latest], [[kimlik('Ece')], 'filo', 'any', BUGUN, BUGUN, true]);
  const b = sor('Ece’nin araç testlerinde paylaştığı T-38 fren raporunun en güncel hali hangisi?');
  assert.deepEqual([b.query.from, b.query.rooms, b.query.text, b.query.file, b.query.since, b.latest, b.past], [[kimlik('Ece')], ['R11'], 'T-38 fren', 'any', null, true, false]);
  const c = sor('Mert ile konuştuğumuz .blf kaydı');
  assert.deepEqual([c.query.with, c.query.from, c.query.file, c.query.text], [[kimlik('Mert')], [], 'blf', '']);
  assert.deepEqual(sor('benim gönderdiğim dosyalar').query.from, ['U01']);
  assert.equal(sor('beni etiketleyen Mert’in mesajları').query.quick, 'me');
  assert.equal(sor('"CAN kaydını ekledim" nerede?').query.text, '"CAN kaydını ekledim"');
});
test('geçmişe gitme izni yalnız kullanıcının açık sözünden çıkar', () => {
  const izin = (x: string) => sor(x).past;
  for (const x of ['Eski mesajları da tara', 'Üç ay önce Ece’nin paylaştığı T-38 fren raporunu bul', 'geçmişte ara: T-38', 'Rocket.Chat’te eski yazışmalara bak', 'Sunucudaki son hâlini tekrar kontrol et']) assert.equal(izin(x), true, x);
  for (const x of ['T-38 fren raporunun en güncel hali', 'Ece’nin raporu', 'eski kopya', 'araç testleri', 'Üç ay önce T-38 fren raporu', 'en son sürüm hangisi']) assert.equal(izin(x), false, x);
});
test('devam sorusu öncekinin kişisini, sözcüklerini ve dosyasını korur', () => {
  const ilk = sor('Ece’nin araç testlerinde paylaştığı T-38 fren raporunun en güncel hali hangisi?'), sonra = sor('Eski mesajları da tara', ilk);
  assert.deepEqual([sonra.query, sonra.past, sonra.latest], [ilk.query, true, true]);
  assert.deepEqual(pastRange(sonra.query, BUGUN, 6).since, '2026-07-05');
  const hafta = sor('geçen hafta', ilk);
  assert.deepEqual([hafta.query.since, hafta.query.until, hafta.query.text, hafta.past, hafta.period], ['2026-12-28', '2027-01-03', 'T-38 fren', false, 'geçen hafta']);
  assert.equal(sor('Sunucudaki son hâlini tekrar kontrol et', ilk).again, true);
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
