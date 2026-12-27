import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clash, describe, isEmpty, marksIn, matcher, searchable, without, wordsOf, type SearchContext } from '../../../src/core/chat/search.ts';
import { noQuery, type ChatQuery, type Post } from '../../../src/core/chat/types.ts';
import { ornek } from './ornek.ts';

const hepsi = ornek.posts.map((p) => searchable(p)), oda = new Map(ornek.rooms.map((r) => [r.id, r]));
const ctx: SearchContext = { me: ornek.me.id, room: (id) => oda.get(id), head: (p) => (p.room === 'R01' ? 'motor' : 'other'), kept: (p) => p.room === 'R02', project: () => null };
const bul = (q: Partial<ChatQuery>) => hepsi.filter(matcher({ ...noQuery, ...q }, ctx)).map((x) => x.post.id).sort();
const kim = (ad: string) => ornek.people.find((p) => p.name === ad)!.id;

test('kişi, etiket ve dosya koşulları birlikte aranır', () => {
  assert.deepEqual(bul({ from: [kim('Mert')], quick: 'me' }), ['M01']);
  assert.deepEqual(bul({ from: [kim('Mert')], file: 'blf' }), ['M03']);
  assert.deepEqual(bul({ from: [kim('Ece')], text: 'filo_v2.pdf' }), ['M31']);
  assert.deepEqual(bul({ from: [kim('Mert')], tagged: [ornek.me.id], file: 'image' }), ['M01']);
  assert.equal(bul({}).length, 55, 'boş sorgu hepsini gösterir');
});
test('özel mesajlar ve konuştuğum kişi', () => {
  const ozel = new Set(ornek.rooms.filter((r) => r.kind === 'dm').map((r) => r.id)), bulunan = bul({ quick: 'dm' });
  assert.ok(bulunan.length > 0 && bulunan.every((id) => ozel.has(ornek.posts.find((p) => p.id === id)!.room)));
  const biri = ornek.rooms.find((r) => r.kind === 'dm')!, kisi = biri.people.find((x) => x !== ornek.me.id)!;
  assert.deepEqual(bul({ with: [kisi] }), ornek.posts.filter((p) => { const r = oda.get(p.room)!; return r.kind === 'dm' && r.people.includes(kisi); }).map((p) => p.id).sort());
});
test('Türkçe harf, büyük harf, tırnak ve özel yazımlar', () => {
  const p = (text: string, ek: Partial<Post> = {}): Post => ({ ...ornek.posts[0]!, id: text, text, files: [], ...ek });
  const eslesir = (metin: string, soz: string, ek: Partial<Post> = {}) => matcher({ ...noQuery, text: soz }, ctx)(searchable(p(metin, ek)));
  assert.ok(eslesir('ISINMA ölçümü', 'ısınma') && eslesir('İlk ÇIKIŞ', 'ilk çıkış') && eslesir('Şartname v3.8 hazır', 'v3.8'));
  assert.ok(eslesir('#428’deki tablo', '#428') && !eslesir('#4281 başka iş', '#4289'));
  assert.ok(eslesir('ölçüm birimi değişti', '"ölçüm birimi"') && !eslesir('birimi ölçüm', '"ölçüm birimi"') && eslesir('birimi ölçüm', 'ölçüm birimi'));
  assert.ok(eslesir('ektedir', 'T-38 fren', { files: [{ id: 'f', name: 'T38_fren_v2.pdf', type: 'application/pdf', size: 1, path: null }] }));
  assert.deepEqual(wordsOf('“fren raporu” v2 v2'), ['fren raporu', 'v2']);
  assert.deepEqual(marksIn('Fren ve FREN', ['fren']), [[0, 4], [8, 12]]);
});
test('gün sınırları İstanbul gününe göredir', () => {
  const gun = (d: string) => bul({ since: d, until: d }).length;
  assert.equal(gun('2027-01-04') + gun('2027-01-05'), 55);
  assert.equal(gun('2027-01-03'), 0);
});
test('sonuç çıkmayınca çelişen koşul bulunur, kaldırılınca sonuç gelir', () => {
  const q: ChatQuery = { ...noQuery, from: [kim('Ece')], file: 'blf' };
  assert.deepEqual(bul(q), []);
  const suclu = clash(hepsi, q, ctx)!;
  assert.ok(suclu === 'file' || suclu === 'from');
  assert.ok(bul(without(q, suclu)).length > 0);
  assert.equal(clash(hepsi, { ...noQuery, text: 'hiçbiryerdeolmayan' }, ctx), null, 'tek koşulda öneri yok');
  assert.ok(isEmpty(noQuery) && !isEmpty(q));
  assert.match(describe(q, (_, id) => ornek.people.find((p) => p.id === id)?.name ?? id, (d) => d), /Ece/);
});
