import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS, autoTextSize, defaultSettings, firstSettings, FONTS, nextTextSize, patchSettings, readSettings, storedSettings, TEXT_SIZES, THEMES } from '../../src/core/settings.ts';

test('kayıt yokken tasarımdaki hâl geçerlidir, dış bağlantılar kapalıdır', () => {
  const a = readSettings(undefined);
  assert.deepEqual(a, defaultSettings);
  assert.deepEqual([a.accent, a.drawing, a.recent, a.lead], ['#7e9fd0', true, true, 10]);
  assert.deepEqual([a.gitlab.on, a.ai.on, a.mirror.on, a.autostart], [false, false, false, false]);
  assert.deepEqual([a.tagged, a.norm.minutes], [true, 0], 'etiketlenen işler Planım’da açık gelir, normal çalışma süresi tahmin edilmez');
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

test('1.0.0 kaydında duran eski varsayılan vurgu çelik mavisine döner, seçilmiş renk kalır', () => {
  // 1.0.0 bütün ayarları birlikte yazardı: yalnız süreyi değiştirenin kaydında da eski yeşil durur.
  const eski = { ...defaultSettings, accent: '#71ebc4', lead: 15 };
  assert.deepEqual([readSettings(eski).accent, readSettings(eski).lead], ['#7e9fd0', 15]);
  assert.equal(readSettings({ ...eski, accent: '#b99afe' }).accent, '#b99afe');
});

test('bu sürümde seçilen her vurgu, eski yeşil de olsa korunur', () => {
  for (const accent of ACCENTS) {
    const kayit = JSON.parse(JSON.stringify(storedSettings(patchSettings(defaultSettings, { accent }))));
    assert.equal(readSettings(kayit).accent, accent);
    assert.deepEqual(Object.keys(readSettings(kayit)), Object.keys(defaultSettings));
  }
});

test('etiketlenen işler 1.8.0’dan gelirken bir kez açılır, sonra kapatanın seçimi durur', () => {
  // 1.8.0 bütün ayarları birlikte yazardı: kutuya hiç dokunmayanın kaydında da “kapalı” durur.
  assert.equal(readSettings({ ...defaultSettings, format: 2, tagged: false }).tagged, true);
  const kapali = JSON.parse(JSON.stringify(storedSettings(patchSettings(defaultSettings, { tagged: false }))));
  assert.equal(readSettings(kapali).tagged, false);
});

test('yazı ekranla birlikte büyür, küçük ekranda tasarımdaki boyunda kalır', () => {
  const boy = (en: number, yuk: number) => autoTextSize(en, yuk);
  assert.deepEqual([boy(1366, 768), boy(1536, 864)], [100, 100]);
  assert.deepEqual([boy(1920, 1080), boy(2048, 1152), boy(2560, 1440)], [125, 135, 165]);
  assert.equal(boy(3440, 1440), 165, 'geniş ekranda yükseklik belirler');
  assert.equal(boy(1080, 1920), 100, 'dik ekranda genişlik belirler');
  assert.equal(boy(3840, 2160), 200, 'en çok iki kat');
});

test('Ctrl + ve Ctrl − bir sonraki boyuta geçer, uçlarda durur', () => {
  assert.deepEqual([nextTextSize(100, 1), nextTextSize(165, 1), nextTextSize(165, -1)], [110, 170, 155]);
  assert.deepEqual([nextTextSize(TEXT_SIZES.at(-1)!, 1), nextTextSize(TEXT_SIZES[0], -1)], [TEXT_SIZES.at(-1), TEXT_SIZES[0]]);
});

test('yazı boyutu listedekilerden biri ya da otomatiktir', () => {
  assert.equal(defaultSettings.textSize, 0);
  assert.deepEqual([125, 37, '125', 0].map((textSize) => readSettings({ textSize }).textSize), [125, 0, 0, 0]);
  const buyuk = patchSettings(defaultSettings, { textSize: 140 });
  assert.deepEqual([buyuk.textSize, patchSettings(buyuk, { textSize: 0 }).textSize], [140, 0], 'otomatiğe geri dönülür');
});

test('görev listesinin boyu otomatik, sınırsız ya da 3 ile 50 iş arasındadır', () => {
  assert.equal(defaultSettings.rows, 0);
  assert.deepEqual([8, 50, -1, 0, 2, 51, 7.5, '8'].map((rows) => readSettings({ rows }).rows), [8, 50, -1, 0, 0, 0, 0, 0]);
});

/** Ayarın dosyaya yazılıp yeniden okunmuş hâli. */
const kaydet = (a: typeof defaultSettings) => readSettings(JSON.parse(JSON.stringify(storedSettings(a))));

test('ilk kurulum açık tema, DM Sans, %110 ve kararlaştırılan çalışma düzeniyle başlar', () => {
  const a = kaydet(patchSettings(defaultSettings, firstSettings));
  assert.deepEqual([a.theme, a.fontId, a.textSize, a.norm], ['light', 'dm-sans', 110, { minutes: 525, days: '012345', saturday: 300 }]);
  assert.deepEqual({ ...a, theme: 'dark', textSize: 0, norm: defaultSettings.norm }, defaultSettings, 'başka ayar değişmez');
});

test('teması olmayan eski kayıt koyu kalır, DM Sans’a geçer, boyutu ve çalışma düzeni aynen döner', () => {
  const { theme: _, fontId: __, format: ___, ...eski } = storedSettings(patchSettings(defaultSettings, { accent: '#b99afe', norm: { minutes: 0, days: '01234' } })) as unknown as Record<string, unknown>;
  const a = readSettings(eski);
  assert.deepEqual([a.theme, a.fontId, a.textSize, a.accent, a.norm], ['dark', 'dm-sans', 0, '#b99afe', { minutes: 0, days: '01234', saturday: 300 }]);
  assert.deepEqual([readSettings({}).theme, readSettings({}).fontId], ['dark', 'dm-sans'], 'boş kayıt ilk kurulum sayılmaz');
});

test('DM Sans güncelleyende bir kez seçilir, sonraki seçim ve öbür ayarlar durur', () => {
  // 1.10.0 bütün ayarları birlikte yazardı: yazı tipine hiç dokunmayanın kaydında da “Mevcut” durur.
  const eski = { ...patchSettings(defaultSettings, { theme: 'light', textSize: 140, accent: '#b99afe', tagged: false }), format: 3 };
  for (const fontId of ['current', 'inter'] as const) {
    const a = readSettings({ ...eski, fontId });
    assert.deepEqual([a.fontId, a.theme, a.textSize, a.accent, a.tagged], ['dm-sans', 'light', 140, '#b99afe', false]);
    assert.equal(kaydet(patchSettings(a, { fontId })).fontId, fontId, 'geçişten sonra seçilen yazı tipi kalır');
  }
});

test('GitLab’a süre gönderme açık gelir, kapatanın seçimi durur', () => {
  assert.equal(readSettings({ gitlab: { on: true, url: 'https://git.test', project: 'ekip/isler' } }).gitlab.send, true);
  assert.equal(kaydet(patchSettings(defaultSettings, { gitlab: { send: false } })).gitlab.send, false);
});

test('her tema ve yazı tipi saklanır, bozuk değer son seçimi değiştirmez', () => {
  for (const theme of THEMES) for (const fontId of FONTS) {
    const a = kaydet(patchSettings(defaultSettings, { theme, fontId }));
    assert.deepEqual([a.theme, a.fontId], [theme, fontId]);
    const bozuk = patchSettings(a, { theme: 'sepya', fontId: 'comic-sans' } as never);
    assert.deepEqual([bozuk.theme, bozuk.fontId], [theme, fontId]);
  }
  assert.deepEqual([readSettings({ theme: 1, fontId: 'x' }).theme, readSettings({ theme: 1, fontId: 'x' }).fontId], ['dark', 'dm-sans']);
});
