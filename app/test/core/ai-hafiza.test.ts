import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expire, issuePref, keepScope, learn, prefLine, prefUse, readMemory, relevant, searchPrefs, titlePref, touch, wordPrefs, type NewPref, type Pref } from '../../src/core/ai-memory.ts';

const GUN = 86_400_000, SIMDI = 200 * GUN;
let sira = 0;
const ekle = (list: Pref[], p: NewPref | null, at = SIMDI) => learn(list, p!, `t${++sira}`, at);
const bag = (metin: string, iid: number, title: string) => issuePref(metin, { iid, title, projectId: 'k' });
const hazir = (n: number, ek: Partial<Pref> = {}): Pref => ({ id: `h${n}`, kind: 'issue', terms: [`konu${n}x`, `terim${n}y`], text: `İş ${n}`, iid: n, projectId: null, uses: 1, pinned: false, made: 0, at: n, ...ek });

test('onaylanan bağlantıdan birkaç sözcük kalır, cümle kalmaz', () => {
  const p = bag('Bugün KTR kablo demetinin son çizimini Ayşe ile bitirdim', 12, 'KTR | Kablo demeti çizimi')!;
  assert.deepEqual([p.kind, p.terms, p.iid, p.text], ['issue', ['KTR', 'Kablo', 'demeti', 'çizimi'], 12, 'KTR | Kablo demeti çizimi']);
  assert.equal(bag('toplantıya katıldım', 40, 'Haftalık toplantı'), null, 'genel sözcükten öğrenilmez');
  assert.ok(bag('birinci ikinci üçüncü dördüncü beşinci altıncı konu', 1, 'Başka ad')!.terms.length <= 4);
});

test('benzer seçim birleşir, aynı sözcükler başka işe bağlanınca yenisi geçerlidir', () => {
  let l = ekle([], bag('Kablo demetini çizdim', 12, 'Kablo demeti çizimi'));
  l = ekle(l, bag('kablo demetinin çizimini düzelttim', 12, 'Kablo demeti çizimi'), SIMDI + 1);
  assert.deepEqual([l.length, l[0]!.uses, l[0]!.at], [1, 2, SIMDI + 1]);
  l = ekle(l, { kind: 'issue', terms: l[0]!.terms, text: 'Yeni kablo işi', iid: 77, projectId: null });
  assert.deepEqual(l.map((p) => p.iid), [77]);
  const sabit = l.map((p) => ({ ...p, pinned: true }));
  assert.deepEqual(ekle(sabit, { kind: 'issue', terms: l[0]!.terms, text: '', iid: 78, projectId: null }).map((p) => p.iid), [78, 77], 'sabitlenen durur');
});

test('başlık kalıbı ve kısaltma yazımı', () => {
  assert.deepEqual(titlePref('KTR | Yedek pil kartı', 'k'), { kind: 'title', terms: [], text: 'KTR | ', iid: null, projectId: 'k' });
  assert.equal(titlePref('Yedek pil kartı', 'k'), null);
  assert.deepEqual(wordPrefs('ktr kartında ki hata', 'KTR kartındaki hata').map((p) => [p.terms, p.text]), [[['ktr'], 'KTR']]);
  assert.deepEqual(wordPrefs('Kartında ki hata', 'Kartındaki hata'), []);
  // Tireli ve rakamlı kısaltma yazıldığı gibi durur, başka yazılışında yine hatırlanır.
  assert.deepEqual(wordPrefs('rs-485 ile can-fd hattını ölçtüm', 'RS-485 ile CAN-FD hattını ölçtüm').map((p) => [p.terms, p.text]), [[['rs-485'], 'RS-485'], [['can-fd'], 'CAN-FD']]);
  const hat = ekle([], wordPrefs('rs-485', 'RS-485')[0]!);
  assert.deepEqual(['rs485 hattı', 'RS-485 hattı', 'hattı ölçtüm'].map((metin) => relevant(hat, metin, new Set(), null).length), [1, 0, 0]);
  assert.equal(ekle(hat, wordPrefs('rs485', 'RS-485')[0]!).length, 1);
  assert.deepEqual([prefLine(ekle([], titlePref('KTR | X', null))[0]!), prefUse(hazir(12)), prefLine(ekle([], wordPrefs('ktr', 'KTR')[0]!)[0]!)], ['Yeni iş başlığı “KTR |” ile başlar', '#12 ile eşleştir', '“ktr” değil “KTR” yazılır']);
});

test('yüz tercih dolunca en uzun süredir kullanılmayan sabitlenmemiş çıkar', () => {
  const dolu = Array.from({ length: 100 }, (_, i) => hazir(i + 1, { pinned: i === 0 })), yeni: NewPref = { kind: 'issue', terms: ['bambaşka', 'sözcük'], text: '', iid: 500, projectId: null };
  const l = ekle(dolu, yeni);
  assert.deepEqual([l.length, l[0]!.iid, l.some((p) => p.iid === 1), l.some((p) => p.iid === 2)], [100, 500, true, false]);
  const hepsiSabit = dolu.map((p) => ({ ...p, pinned: true }));
  assert.equal(ekle(hepsiSabit, yeni), hepsiSabit, 'hepsi sabitse yenisi eklenmez');
  assert.equal(ekle(hepsiSabit, { ...yeni, terms: ['konu5x', 'terim5y'], iid: 5 }).find((p) => p.iid === 5)!.uses, 2, 'var olan yine güncellenir');
});

test('doksan gün kullanılmayan unutulur, sabitlenen durur', () => {
  const l = [hazir(1, { at: SIMDI - 90 * GUN }), hazir(2, { at: SIMDI - 89 * GUN }), hazir(3, { at: 0, pinned: true })];
  assert.deepEqual(expire(l, SIMDI).map((p) => p.iid), [2, 3]);
  assert.equal(expire(l, SIMDI, 0).length, 3);
  assert.deepEqual(expire(touch(l, ['h1'], SIMDI), SIMDI).map((p) => p.iid), [1, 2, 3], 'kullanılınca süre yeniden başlar');
});

test('isteğe en çok beş ilgili tercih girer, kapanan işinki girmez', () => {
  const l = [...Array.from({ length: 8 }, (_, i) => hazir(i + 1, { terms: ['kablo', `ek${i}z`] })), hazir(20, { terms: ['pompa', 'basınç'] }), ...ekle([], titlePref('KTR | X', 'k'))], acik = new Set([1, 2, 3, 4, 5, 6, 7, 20]);
  const sonuc = relevant(l, 'Kablo ek3z çizimi', acik, 'k');
  assert.equal(sonuc.length, 5);
  assert.equal(sonuc[0]!.iid, 4, 'bütün sözcükleri geçen önce');
  assert.ok(!sonuc.some((p) => p.iid === 8 || p.iid === 20));
  assert.deepEqual(relevant(l, 'başka konu', acik, 'k').map((p) => p.kind), ['title']);
  assert.deepEqual(relevant(l, 'başka konu', acik, 'baska'), []);
  assert.equal(relevant(l, 'Kablo ek3z çizimi', acik, 'k', 2).length, 2);
});

test('kapsamlar ayrıdır, bozuk kayıt atlanır', () => {
  const m = keepScope(keepScope({}, 'https://a.test/x#1', [hazir(1)]), 'https://a.test/x#2', [hazir(2)]);
  assert.deepEqual([m['https://a.test/x#1']!.length, m['https://a.test/x#2']![0]!.iid], [1, 2]);
  assert.deepEqual(Object.keys(keepScope(m, 'https://a.test/x#1', [])), ['https://a.test/x#2'], 'boşalan kapsam kalkar');
  let cok = keepScope({}, 'sabitli', [hazir(1), hazir(2, { pinned: true })]);
  for (let i = 0; i < 9; i++) cok = keepScope(cok, `hesap${i}`, [hazir(i)]);
  assert.deepEqual([Object.keys(cok).length, cok.hesap0, cok.sabitli!.map((p) => p.iid)], [9, undefined, [2]], 'eski hesaptan yalnız sabitlenen kalır');
  assert.deepEqual(readMemory({ a: [hazir(1), { id: 'x' }, null, 5], b: 'bozuk' }), { a: [hazir(1)], b: [] });
  for (const x of [undefined, null, 3, 'x', []]) assert.deepEqual(readMemory(x), {});
});

test('arama: ada, kullanımına ve türüne göre; sabitlenen önce', () => {
  const l = [hazir(1, { terms: ['kablo'], at: 5 }), hazir(2, { terms: ['pompa'], at: 9 }), hazir(3, { terms: ['Kablo', 'demeti'], at: 1, pinned: true })];
  assert.deepEqual(searchPrefs(l, 'KABLO', null).map((p) => p.iid), [3, 1]);
  assert.deepEqual(searchPrefs(l, '#2', null).map((p) => p.iid), [2]);
  assert.deepEqual(searchPrefs(l, '', 'title'), []);
  assert.deepEqual(searchPrefs(l, '', null).map((p) => p.iid), [3, 2, 1]);
});
