import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readQuery } from '../../../src/core/chat/prefs.ts';
import { clash, describe, isEmpty, marksIn, matcher, searchable, soughtIn, without, wordsOf, type SearchContext } from '../../../src/core/chat/search.ts';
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
test('en az biri geçmeli ve geçmemeli koşulları; düz metin ve tırnak eskisi gibi aranır', () => {
  const tek = (metin: string, q: Partial<ChatQuery>, ek: Partial<Post> = {}) => matcher({ ...noQuery, ...q }, ctx)(searchable({ ...ornek.posts[0]!, id: metin, text: metin, files: [], ...ek }));
  const dosya = [{ id: 'f', name: 'T38_batarya_v2.pdf', type: 'application/pdf', size: 1, path: null }];
  assert.deepEqual(['Fren hazır', 'BATARYA hazır', 'Motor hazır'].map((m) => tek(m, { any: [['fren', 'batarya']] })), [true, true, false]);
  assert.deepEqual(['Fren testi', 'Batarya testi', 'Fren hazır'].map((m) => tek(m, { text: 'testi', any: [['fren', 'batarya']] })), [true, true, false], 'öbür sözcükler yine geçmelidir');
  assert.deepEqual(['Fren testi bitti', 'Test edilen fren', 'Balata bitti'].map((m) => tek(m, { any: [['fren testi', 'balata']] })), [true, false, true], 'iki sözcüklü seçenekte ikisi de geçmelidir');
  assert.deepEqual(['Fren testi', 'testi yapılan fren'].map((m) => tek(m, { any: [['"fren testi"', 'balata']] })), [true, false], 'tırnaklı seçenek birebirdir');
  assert.deepEqual(['Motor hazır', 'Motorun bataryası', 'Motor'].map((m) => tek(m, { text: 'motor', not: ['batarya'] })), [true, false, true]);
  assert.equal(tek('Motor raporu ektedir', { text: 'motor', not: ['batarya'] }, { files: dosya }), false, 'dosyanın adında geçen de hariçtir');
  assert.deepEqual([tek('Rapor', { not: ['T-38'] }, { files: dosya }), tek('Rapor', { any: [['T-38', 'fren']] }, { files: dosya })], [false, true], 'kod dosya adında çizgisiz de yazılır');
  assert.deepEqual(['Fren testi', 'Fren hazır'].map((m) => tek(m, { not: ['fren testi'] })), [false, true]);
  assert.deepEqual([tek('Merhaba', { notFrom: [ornek.posts[0]!.from] }), tek('Merhaba', { notFrom: ['yok'] }), tek('Merhaba', { notRooms: [ornek.posts[0]!.room] }), tek('Merhaba', { notRooms: ['yok'] })], [false, true, false, true]);
  // Arama kutusuna yazılan bağlaç sözcüktür, koşul değildir.
  assert.deepEqual(['fren veya batarya', 'fren', 'batarya'].map((m) => tek(m, { text: 'fren veya batarya' })), [true, false, false]);
  assert.ok(tek('batarya hariç hepsi', { text: 'batarya hariç' }) && !tek('motor', { text: 'batarya hariç' }) && tek('motor değil', { text: '"motor değil"' }));
});
test('bağlaç koşulları tek tek kaldırılır, çelişki bulunur, adı yazılır, kayıttan bozulmadan döner', () => {
  const q: ChatQuery = { ...noQuery, text: 'rapor', any: [['fren testi', 'batarya'], ['v1', 'v2']], not: ['balata'], notFrom: [kim('Ece')], notRooms: ['R01'] };
  assert.deepEqual([without(q, 'any').any, without(q, 'any').not], [[], ['balata']]);
  assert.deepEqual([without(q, 'not')].map((x) => [x.not, x.notFrom, x.notRooms, x.any.length]), [[[], [], [], 2]]);
  assert.deepEqual(['any', 'not', 'notFrom', 'notRooms'].map((k) => isEmpty({ ...noQuery, [k]: q[k as 'not'] })), [false, false, false, false]);
  assert.deepEqual(soughtIn(q), ['rapor', 'fren', 'testi', 'batarya', 'v1', 'v2'], 'hariç tutulan sözcük sonuçta işaretlenmez');
  const ad = (kind: string, id: string) => (kind === 'person' ? ornek.people.find((p) => p.id === id)!.name : '#motor');
  assert.equal(describe(q, ad, (d) => d), 'rapor + fren testi ya da batarya + v1 ya da v2 + balata, Ece, #motor hariç');
  assert.deepEqual(readQuery(JSON.parse(JSON.stringify(q))), q);
  assert.deepEqual(readQuery({ text: 'eski sürümde saklanan arama' }), { ...noQuery, text: 'eski sürümde saklanan arama' });
  assert.deepEqual([readQuery({ any: [['a', 5, ''], 'x', ['tek'], []], not: [7, ' b '], notFrom: 'U1' })].map((x) => [x.any, x.not, x.notFrom]), [[[['tek']], ['b'], []]], 'bozuk koşul atılır');
  const dar: ChatQuery = { ...noQuery, from: [kim('Mert')], any: [['hiçbiryerdeolmayan', 'buda']] };
  assert.equal(clash(hepsi, dar, ctx), 'any');
  assert.equal(clash(hepsi, { ...noQuery, from: [kim('Mert')], notFrom: [kim('Mert')] }, ctx), 'not');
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
