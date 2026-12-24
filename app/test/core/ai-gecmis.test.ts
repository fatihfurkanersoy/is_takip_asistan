import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVERY_ROW, filterLog, noLog, readLog, shortMs, trimLog, type AiRow } from '../../src/core/ai-log.ts';
import { noPrompts } from '../../src/core/ai-prompts.ts';
import { defaultSettings, patchSettings, readSettings } from '../../src/core/settings.ts';

const GUN = 86_400_000, SIMDI = Date.parse('2026-12-24T18:00:00Z'), BUGUN = Date.parse('2026-12-24T00:00:00Z');
const satir = (id: string, ek: Partial<AiRow> = {}): AiRow => ({
  id, at: SIMDI, job: 'match', place: 'log', end: 'ready', ms: 1400, version: 'v1', parts: ['match'], scanned: 24, sent: 15, labels: 0, prefs: 2, records: 1, shortened: false, tokens: null, iid: null, ...ek,
});

test('otuz günden eskiler ve kullanılmayan yönerge metinleri gider', () => {
  const l = trimLog({ rows: [satir('a'), satir('b', { at: SIMDI - 29 * GUN, version: 'v2' }), satir('c', { at: SIMDI - 30 * GUN, version: 'v3' }), satir('d', { at: SIMDI + GUN })], texts: { v1: 'bir', v2: 'iki', v3: 'üç' }, last: null }, SIMDI);
  assert.deepEqual([l.rows.map((r) => r.id), l.texts], [['a', 'b'], { v1: 'bir', v2: 'iki' }]);
  assert.equal(trimLog({ ...noLog(), rows: Array.from({ length: 1200 }, (_, i) => satir(`${i}`)) }, SIMDI).rows.length, 1000);
});

test('tarih, tür, ekran, süre ve sonuçla süzülür', () => {
  const r = [satir('a'), satir('b', { at: BUGUN - GUN, job: 'text', end: 'applied', ms: 9000 }), satir('c', { at: BUGUN - 8 * GUN, place: 'quick', end: 'timeout', ms: 8001 }), satir('d', { end: 'cancelled', ms: 300 })];
  const bak = (f: object) => filterLog(r, { ...EVERY_ROW, ...f }, BUGUN).map((x) => x.id).join('');
  assert.deepEqual([bak({}), bak({ days: 1 }), bak({ days: 7 }), bak({ job: 'text' }), bak({ place: 'quick' }), bak({ end: 'failed' }), bak({ end: 'cancelled' }), bak({ speed: 'fast' }), bak({ speed: 'slow' })],
    ['abcd', 'ad', 'abd', 'b', 'c', 'c', 'd', 'ad', 'bc']);
});

test('eski ya da bozuk kayıt uygulamayı bozmaz', () => {
  for (const x of [undefined, null, 'x', {}, { rows: 5, texts: 3, last: 'x' }]) assert.deepEqual(readLog(x), noLog());
  const { tokens: _, scanned: __, ...eksik } = satir('a');
  assert.deepEqual(readLog({ rows: [eksik, { id: 'b' }], texts: { v1: 'x' }, last: { at: 1, input: 5, output: 2, guessed: true } }), { rows: [satir('a', { scanned: 0 })], texts: { v1: 'x' }, last: { at: 1, input: 5, output: 2, guessed: true } });
  assert.deepEqual([shortMs(344), shortMs(1449), shortMs(12_400)], ['340 ms', '1,4 sn', '12 sn']);
});

test('ayarlar: eski kayıtta olmayan alanlar varsayılanı alır, geçersiz değer reddedilir', () => {
  const eski = readSettings({ format: 2, ai: { on: true, url: 'http://localhost:1/v1', model: 'm', status: false, tasks: true, day: true } });
  assert.deepEqual([eski.ai.on, eski.ai.status, eski.ai.typing, eski.ai.drafts, eski.ai.wording, eski.ai.remember, eski.ai.examples, eski.ai.forget, eski.ai.capacity, eski.ai.shortenAt], [true, false, true, true, true, true, 5, 90, 0, 80]);
  assert.deepEqual(eski.ai.prompts, noPrompts());
  const s = patchSettings(defaultSettings, { ai: { examples: 9, capacity: 200_000, shortenAt: 12, forget: -1, prompts: { ...noPrompts(), match: 'Kısa bak.', text: 'x'.repeat(2001) } } });
  assert.deepEqual([s.ai.examples, s.ai.capacity, s.ai.shortenAt, s.ai.forget, s.ai.prompts.match, s.ai.prompts.text], [5, 200_000, 80, 90, 'Kısa bak.', '']);
  assert.equal(patchSettings(defaultSettings, { ai: { capacity: 100 } }).ai.capacity, 0);
});
