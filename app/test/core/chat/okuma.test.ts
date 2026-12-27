import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partOf, topicQuestion } from '../../../src/core/chat/ai.ts';
import { readTopic, type ReadContext } from '../../../src/core/chat/read.ts';
import type { Post } from '../../../src/core/chat/types.ts';
import { whens } from '../../../src/core/chat/when.ts';
import { instant } from '../../../src/core/dates.ts';

const SALI = '2026-12-22', soru: ReadContext = { me: 'U01', kind: 'channel', now: instant(SALI, 700), names: (id) => id };
const mesaj = (id: string, text: string, dk = 600, from = 'U02'): Post => ({ id, room: 'R', at: instant(SALI, dk), edited: instant(SALI, dk), root: id === 'a' ? null : 'a', from, text, mentions: text.includes('@ben') ? ['U01'] : [], files: [], quotes: [] });
const oku = (text: string) => readTopic([mesaj('a', text)], soru).actions.map((a) => [a.kind, a.state, a.when]);

const YARIN = { day: '2026-12-23', start: 840, end: null };

test('davette geçen sürüm numarası toplantının saati sanılmaz', () => {
  for (const x of ['v2.10 sürümünü', '2.10 sürümünü', '2.10 sürümündeki hatayı', '2.10 versiyonunu', 'sürüm 2.10’u']) assert.deepEqual(oku(`@ben yarın 14.00’te toplantı var, ${x} konuşacağız.`), [['meeting', 'sure', YARIN]], x);
  // Toplantının kendi adı “sürüm toplantısı” olabilir, saati düşmez.
  for (const x of ['14.00', '14:00', '14.00’te', 'saat 14.00']) assert.deepEqual(oku(`@ben yarın ${x} sürüm toplantısı var.`), [['meeting', 'sure', YARIN]], x);
});
test('sürüm ve ölçü saat değildir, yanındaki gün durur', () => {
  const saat = (x: string) => whens(x, SALI).map((w) => [w.day, w.start]);
  for (const x of ['Sürüm 2.10 yarın çıkacak', 'Yarın 2.10 sürümü çıkacak', 'Yarın 12.50 voltluk kaynağı getir', 'Yarın 12.50 V ile deneriz']) assert.deepEqual(saat(x), [['2026-12-23', null]], x);
  assert.deepEqual(saat('Sürüm yarın 14.30’da çıkacak'), [['2026-12-23', 870]]);
  assert.deepEqual(saat('Sürümü 2.10’da yayınlarız'), [[null, 130]], '“2.10’da” saattir');
});
test('“ölçümü” ve “sistemi” soru sanılmaz; davet kesin kalır, yanıtım isteği kapatır', () => {
  for (const x of ['ölçümü', 'yeni sürümü', 'sistemi', 'bakımı', 'alarmı']) assert.deepEqual(oku(`@ben yarın 14.00’te toplantı var, ${x} konuşacağız.`), [['meeting', 'sure', YARIN]], x);
  const [is] = readTopic([mesaj('a', '@ben ölçümü gönderir misin?'), mesaj('b', 'Ölçümü gönderdim.', 650, 'U01')], soru).actions;
  assert.deepEqual([is!.kind, is!.state, is!.waits], ['task', 'done', false]);
  assert.equal(readTopic([mesaj('a', 'Yarın sahada ölçüm var.'), mesaj('b', 'Ölçümü ben yaparım.', 650, 'U01')], soru).mine, true);
  // Ayrı ve bitişik yazılan soru eki tanınır.
  for (const x of ['toplantı olur mu', 'toplantı olurmu', 'toplantı var mı', 'toplantı yapalımmı']) assert.deepEqual(oku(`@ben yarın 14.00’te ${x}`), [['note', 'unsure', YARIN]], x);
});
test('çok uzun ilk mesaj yanıtları modelden saklamaz, soru yine sınırda kalır', () => {
  const uzun = (id: string, boy: number, dk?: number) => mesaj(id, 'ölçüm 1 2 3 '.repeat(2000).slice(0, boy), dk), giden = (posts: Post[]) => partOf(posts, readTopic(posts, soru));
  const yanitlar = Array.from({ length: 12 }, (_, i) => mesaj(`y${i + 1}`, `Yanıt ${i + 1}: değerlere baktım.`, 605 + i * 5));
  for (const boy of [500, 8000, 20_000]) assert.equal(giden([uzun('a', boy), ...yanitlar]).length, 13, `${boy} harflik ilk mesaj`);
  // Hepsi uzunsa ana mesaj ile sığan son mesajlar gider.
  const son = giden([uzun('a', 20_000), ...yanitlar.map((p, i) => uzun(p.id, 20_000, 605 + i * 5))]);
  assert.deepEqual(son.map((p) => p.id), ['a', 'y10', 'y11', 'y12']);
  assert.ok(topicQuestion(son, { ...soru, place: 'motor-test', purpose: null, heads: [] }).user.length < 7000);
});
