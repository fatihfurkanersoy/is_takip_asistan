import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, readSettings } from '../../src/core/settings.ts';

test('kayıt yokken tasarımdaki hâl geçerlidir, dış bağlantılar kapalıdır', () => {
  const a = readSettings(undefined);
  assert.deepEqual(a, defaultSettings);
  assert.deepEqual([a.accent, a.drawing, a.recent, a.lead], ['#71ebc4', true, true, 10]);
  assert.deepEqual([a.gitlab.on, a.ai.on, a.mirror.on, a.autostart], [false, false, false, false]);
});

test('eksik ve bozuk alanlar varsayılana döner, tanınmayan alan atılır', () => {
  const a = readSettings({ accent: 'kırmızı', drawing: false, lead: '5', fazla: 1, gitlab: { url: 'https://git.test/', on: 'evet' } });
  assert.equal(a.accent, defaultSettings.accent);
  assert.equal(a.drawing, false);
  assert.equal(a.lead, 10);
  assert.ok(!('fazla' in a));
  assert.deepEqual(a.gitlab, { ...defaultSettings.gitlab, url: 'https://git.test/' });
});

test('uyarı süresi 0 ile 120 dakika arasında kalır', () => {
  assert.equal(readSettings({ lead: 15 }).lead, 15);
  assert.equal(readSettings({ lead: 500 }).lead, 10);
  assert.equal(readSettings({ lead: -1 }).lead, 10);
});
