import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Command } from '../../src/core/commands.ts';
import type { Day } from '../../src/core/dates.ts';
import { markdownFiles } from '../../src/core/markdown.ts';
import { emptyState, type State } from '../../src/core/model.ts';
import { workFileName, workMarkdown } from '../../src/core/work-markdown.ts';
import { an, yap as uygula } from './yardim.ts';
import { cagi, CARSAMBA, onGun, satir } from './calisma-ornek.ts';

const ORNEK = fs.readFileSync(new URL('./calisma-ornek.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sirala = (s: State, day: Day, ...k: Command[]) => k.reduce((x, c) => uygula(x, c, cagi(day)).state, s);
const metin = (s: State, from: Day = '2026-12-14', to: Day = CARSAMBA) => workMarkdown(s, from, to).text;
const gorevler = (md: string) => md.split('\n').filter((l) => /^\s*- \[[ x]\]/.test(l));

test('on günlük örneğin çıktısı beklenen metinle harfi harfine aynıdır', () => {
  const md = workMarkdown(onGun(), '2026-12-14', CARSAMBA);
  assert.equal(md.text, ORNEK);
  assert.deepEqual([md.days, md.works], [10, 17]);
  const say = (x: string | RegExp) => md.text.split(x).length - 1;
  assert.deepEqual([say('Süre girilmedi'), say('Mesai girilmedi'), say('İZİNLİ'), say('TATİL'), say('- [ ]'), say('- [x]')], [1, 1, 1, 1, 5, 12]);
});

test('kısaltılan önizleme tamamının başıdır, sayılar yine tamamını sayar', () => {
  const s = onGun(), uc = workMarkdown(s, '2026-12-14', CARSAMBA, 3);
  assert.ok(ORNEK.startsWith(uc.text.trimEnd()));
  assert.deepEqual([uc.text.split('### ').length - 1, uc.days, uc.works], [3, 10, 17]);
});

test('aralığın iki ucu da dahildir, hafta başlığı tam hafta olsa da içerik aralıkla sınırlıdır', () => {
  const s = onGun();
  assert.equal(metin(s, CARSAMBA), [
    '# ARALIK 2026', '## 21.12.2026 – 27.12.2026', '### Çarşamba 23 Aralık\n08:30 – 18:30 | 10 saat | 1 saat yemek | Net 9 saat',
    '- [ ] (2 saat) Saha testine hazırlık\n- [x] (2 saat 30 dk) CAN kayıtlarını inceleme\n- [ ] (1 saat 30 dk) Şarj eğrilerini karşılaştırma\n',
  ].join('\n\n'));
  assert.deepEqual(metin(s, '2026-12-16', '2026-12-18').match(/^### .+$/gm), ['### Cuma 18 Aralık', '### Perşembe 17 Aralık', '### Çarşamba 16 Aralık']);
  assert.deepEqual(workMarkdown(s, '2026-01-01', '2026-01-31'), { text: '', days: 0, works: 0 }, 'kaydı olmayan günler yazılmaz');
});

test('ay ve yıl sınırında hiçbir çalışma kaybolmaz ya da yinelenmez', () => {
  let s = emptyState();
  for (const [day, title] of [['2026-12-31', 'Yılın son işi'], ['2027-01-01', 'Yılın ilk işi'], ['2026-11-30', 'Kasım işi'], ['2026-12-01', 'Aralık işi']]) {
    s = sirala(s, '2027-01-02', { type: 'work.add', day: day!, title: title!, minutes: 60 });
  }
  assert.deepEqual(metin(s, '2026-11-01', '2027-01-31').split('\n').filter((l) => /^(#|- )/.test(l)), [
    '# OCAK 2027', '## 28.12.2026 – 03.01.2027', '### Cuma 1 Ocak', '- [ ] (1 saat) Yılın ilk işi',
    '# ARALIK 2026', '## 28.12.2026 – 03.01.2027', '### Perşembe 31 Aralık', '- [ ] (1 saat) Yılın son işi',
    '## 30.11.2026 – 06.12.2026', '### Salı 1 Aralık', '- [ ] (1 saat) Aralık işi',
    '# KASIM 2026', '## 30.11.2026 – 06.12.2026', '### Pazartesi 30 Kasım', '- [ ] (1 saat) Kasım işi',
  ]);
});

test('süresi değişmiş satır açık kutuyla ve önceki süresiyle yazılır', () => {
  const s0 = onGun(), id = satir(s0, CARSAMBA, 'Saha testine hazırlık').id;
  const s = sirala(s0, CARSAMBA, { type: 'work.mark', id, done: true }, { type: 'work.edit', id, minutes: 300 });
  assert.ok(metin(s).includes('- [ ] (5 saat) Saha testine hazırlık · GitLab kontrolü gerekli, önceki işaret 2 saat\n'));
  const t = satir(s, '2026-12-22', 'Sensör kartı lehim kontrolü').id;
  const suresiz = sirala(s, CARSAMBA, { type: 'work.mark', id: t, done: true }, { type: 'work.edit', id: t, minutes: 45 });
  assert.ok(metin(suresiz).includes('- [ ] (45 dk) Sensör kartı lehim kontrolü · GitLab kontrolü gerekli, önceki işaret süresizdi\n'));
  assert.equal(metin(sirala(s, CARSAMBA, { type: 'work.mark', id, done: true })).includes('kontrolü gerekli'), false);
});

test('boş, yarım, molasız ve izinli günler tek satırla anlatılır', () => {
  const s = sirala(emptyState(), CARSAMBA,
    { type: 'work.day', day: CARSAMBA, kind: 'work' }, { type: 'work.day', day: '2026-12-22', kind: 'work', start: 510, end: null, rest: 60 },
    { type: 'work.day', day: '2026-12-21', kind: 'work', start: 480, end: 1020, rest: 0 }, { type: 'work.add', day: '2026-12-20', title: 'Evden', minutes: 30 }, { type: 'work.day', day: '2026-12-20', kind: 'leave' });
  const satirlar = metin(s).split('\n');
  const altinda = (baslik: string) => satirlar[satirlar.indexOf(baslik) + 1];
  assert.deepEqual(['### Çarşamba 23 Aralık', '### Salı 22 Aralık', '### Pazartesi 21 Aralık', '### Pazar 20 Aralık'].map(altinda), [
    'BOŞ', '08:30 – … | Çıkış girilmedi', '08:00 – 17:00 | 9 saat | Yemek yok | Net 9 saat', 'İZİNLİ',
  ]);
  assert.ok(metin(s).includes('İZİNLİ\n\n- [ ] (30 dk) Evden\n'), 'izinli günde yazılmış iş kaybolmaz');
});

test('başlıktaki satır sonu ve işaretler fazladan görev açmaz, düz metin olduğu gibi kalır', () => {
  const ekle = (title: string, note = '') => metin(sirala(emptyState(), CARSAMBA, { type: 'work.add', day: CARSAMBA, title, minutes: 60, note }));
  assert.equal(gorevler(ekle('Rapor\n- [ ] sahte görev\r\n# Başlık')).length, 1);
  assert.ok(ekle('Rapor\n- [ ] sahte görev').includes('- [ ] (1 saat) Rapor - \\[ ] sahte görev\n'));
  assert.equal(gorevler(ekle('İş', '[x] nottaki kutu')).length, 1, 'not da görev sayılmaz');
  assert.ok(ekle('İş', 'Kablolar yenilendi').endsWith('- [ ] (1 saat) İş\n  - Kablolar yenilendi\n'));
  assert.ok(ekle('PRJ_12: şema #31, 3.3V – [ECU] ölçümü, %50').includes(') PRJ_12: şema #31, 3.3V – [ECU] ölçümü, %50\n'));
  assert.ok(ekle('*kalın* <b> [[bağ]] ==vurgu== %%gizli%% _eğik_ `kod`').includes(') \\*kalın\\* \\<b> \\[[bağ]] \\==vurgu\\== \\%%gizli\\%% \\_eğik\\_ \\`kod\\`\n'));
});

test('iç kimlik, bağlantı ve proje bilgisi çıkmaz', () => {
  const s = onGun(), md = metin(s);
  for (const e of Object.values(s.workEntries)) assert.equal(md.includes(e.id), false);
  for (const gizli of ['gitlab.ornek', 'ekip/isler', '#142', 'Motor ECU']) assert.equal(md.includes(gizli), false, gizli);
});

test('haftalık ve proje kopyası günlükten etkilenmez', () => {
  const s = onGun(), dosyalar = markdownFiles(s, an(CARSAMBA)), bos = markdownFiles({ ...s, workDays: {}, workEntries: {} }, an(CARSAMBA));
  assert.deepEqual(dosyalar, bos);
});

test('dosya adı dönemi taşır', () => {
  assert.equal(workFileName('2026-12-14', CARSAMBA), 'calisma-2026-12-14_2026-12-23.md');
  assert.equal(workFileName(CARSAMBA, CARSAMBA), 'calisma-2026-12-23.md');
});
