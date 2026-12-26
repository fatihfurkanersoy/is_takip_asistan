// Tema ve yazı tipi: ilk kurulumun görünümü, ayardan geçiş, programla gelen yazı tipleri ve küçük pencereler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { FONTS } from '../../src/core/settings.ts';
import { ANAHTAR, ekibiKur, sahteGitLab } from '../sahte-gitlab.ts';
import { ac, arkadaOkundu, boyut, buyudu, cagir, ctrl, dugme, kayitlar, komut, kucukPencere, otur, pencere, type Acilis, type Uygulama } from './yardim.ts';

async function dene(ad: string, secenek: Acilis, is: (u: Uygulama) => Promise<void>) {
  await test(ad, async () => {
    const u = await ac(secenek);
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
}
const AILE = { 'dm-sans': 'DM Sans Variable', inter: 'Inter Variable', manrope: 'Manrope Variable', 'source-sans-3': 'Source Sans 3 Variable' } as const;
const ayar = (p: Page) => cagir<{ settings: { theme: string; fontId: string; textSize: number; accent: string; norm: object } }>(p, 'boot').then((b) => b.settings);
/** Sayfanın gerçekten çizilen teması ve yazı ailesi. */
const gorunen = (p: Page) => p.evaluate(() => {
  const kok = document.documentElement, iz = document.querySelector('.iz')!;
  return [kok.dataset.theme, getComputedStyle(kok).colorScheme, getComputedStyle(kok).backgroundColor, getComputedStyle(iz).fontFamily.split(',')[0]!.replaceAll('"', '')];
});
const ACIK = ['light', 'light', 'rgb(239, 242, 247)'], KOYU = ['dark', 'dark', 'rgb(14, 17, 23)'];
const olunca = async <T>(oku: () => Promise<T>, beklenen: T) => {
  for (let i = 0; i < 60; i++) {
    if (JSON.stringify(await oku()) === JSON.stringify(beklenen)) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.deepEqual(await oku(), beklenen);
};
const tema = (p: Page, ad: 'Açık' | 'Koyu') => p.getByRole('radio', { name: ad });

for (const ekran of ['1920x1080', '2560x1440']) {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-ilk-gorunum-')), ortam = { ASISTAN_EKRAN: ekran };
  const NORM = { minutes: 525, days: '012345', saturday: 300 };
  await dene(`ilk kurulum ${ekran} ekranda açık tema, DM Sans ve %110 ile başlar`, { ornek: false, ilk: true, klasor, ortam }, async (u) => {
    const { p } = u, a = await ayar(p);
    assert.deepEqual([a.theme, a.fontId, a.textSize, a.norm], ['light', 'dm-sans', 110, NORM]);
    assert.deepEqual(await gorunen(p), [...ACIK, AILE['dm-sans']]);
    await buyudu(u, p, 110);
    assert.deepEqual(Object.keys((await kayitlar(p)).workDays), [], 'çalışma düzeni günlüğe kayıt düşmez');
  });
  await dene(`${ekran}: yeniden açılınca görünüm durur, Otomatik ekrana göre hesaplanır`, { ornek: false, ilk: true, klasor, ortam }, async (u) => {
    const { p } = u;
    assert.deepEqual([(await ayar(p)).textSize, (await ayar(p)).norm], [110, NORM]);
    assert.deepEqual(await gorunen(p), [...ACIK, AILE['dm-sans']]);
    await cagir(p, 'settings', { textSize: 0 });
    await buyudu(u, p, ekran === '2560x1440' ? 165 : 125);
  });
  fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

const kasa = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-gorunum-'));
await dene('tema ve yazı tipi Ayarlar’ın en üstündedir, klavyeyle değişir, öbür seçimlere dokunmaz', { ornek: false, klasor: kasa }, async (u) => {
  const { p } = u;
  assert.deepEqual(await gorunen(p), [...KOYU, (await gorunen(p))[3]], 'önceden kullanılmış klasör koyu açılır');
  const once = await kayitlar(p);
  await cagir(p, 'settings', { accent: '#b99afe', textSize: 140 });
  await buyudu(u, p, 140);
  for (const [en, boy] of [[1240, 925], [420, 700]] as const) {
    await boyut(u.app, en, boy);
    await dugme(p, 'Ayarlar').click();
    const kutu = await p.locator('.setting').first().evaluate((x) => [x.querySelector('b')!.textContent, x.getBoundingClientRect().bottom <= innerHeight, x.closest('.panel')!.querySelector('h2')!.textContent]);
    assert.deepEqual(kutu, ['Tema', true, 'Görünüm'], `${en} px: kaydırmadan görünür`);
  }
  await boyut(u.app, 1240, 925);
  assert.deepEqual(await p.locator('.panel', { has: p.getByRole('radiogroup', { name: 'Tema' }) }).locator('.setting b').allTextContents().then((x) => x.slice(0, 4)), ['Tema', 'Yazı tipi', 'Yazı boyutu', 'Vurgu rengi']);
  await tema(p, 'Koyu').focus();
  await p.keyboard.press('ArrowLeft');
  await olunca(() => gorunen(p).then((x) => x.slice(0, 3)), ACIK);
  assert.deepEqual([await tema(p, 'Açık').isChecked(), await p.evaluate(() => (document.activeElement as HTMLInputElement).value)], [true, 'light'], 'odak seçilen düğmede kalır');
  assert.deepEqual([(await ayar(p)).accent, (await ayar(p)).textSize, (await ayar(p)).fontId], ['#b99afe', 140, 'dm-sans']);

  const secim = p.getByLabel('Yazı tipi', { exact: true }), ornek = p.locator('.specimen');
  assert.deepEqual(await secim.locator('option').allTextContents(), ['DM Sans', 'Inter', 'Manrope', 'Source Sans 3', 'Mevcut']);
  assert.equal(await ornek.textContent(), 'Çalışma günlüğü · Işık ölçümü · 09:35 · #142');
  const enler = new Set<number>();
  await secim.focus();
  for (const id of FONTS) {
    await secim.selectOption(id);
    if (id !== 'current') await olunca(() => gorunen(p).then((x) => x[3]), AILE[id]);
    assert.ok(await secim.evaluate((x) => x === document.activeElement), 'odak listede kalır');
    await p.evaluate(() => document.fonts.ready);
    await otur(p);
    enler.add(await ornek.evaluate((x) => { const r = document.createRange(); r.selectNodeContents(x); return Math.round(r.getBoundingClientRect().width * 10); }));
  }
  assert.ok(enler.size >= 4, `yazı tipleri gerçekten farklı çizilir: ${[...enler]}`);
  await secim.selectOption('manrope');
  // Ctrl 0 yalnız boyutu Otomatik’e döndürür.
  await ctrl(u, '0');
  await olunca(async () => { const a = await ayar(p); return [a.textSize, a.theme, a.fontId, a.accent]; }, [0, 'light', 'manrope', '#b99afe']);
  assert.deepEqual(await kayitlar(p), once, 'görünüm değişince kayıt ve geçmiş oluşmaz');
});
await dene('seçilen tema ve yazı tipi yeniden açılınca ilk çizimde bile durur', { ornek: false, klasor: kasa }, async ({ p, app }) => {
  assert.deepEqual(await gorunen(p), [...ACIK, AILE.manrope]);
  // Koyu bir kare görünmesin diye seçim, betik çalışmadan önce sayfanın kendisinde yazar.
  assert.match(await app.evaluate(({ net }, adres) => net.fetch(adres).then((r) => r.text()), p.url()), /<html[^>]*data-theme="light"[^>]*data-font="manrope"/);
});
await dene('yedekten dönünce ve bozuk değer gelince görünüm seçildiği gibi kalır', { ornek: false, klasor: kasa }, async ({ p, app }) => {
  const dosya = path.join(os.tmpdir(), `asistan-gorunum-${process.pid}.db`);
  await app.evaluate(({ dialog }, f) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: f })) as never;
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [f] })) as never;
  }, dosya);
  await cagir(p, 'settings', { theme: 'dark', fontId: 'inter', textSize: 0, norm: { minutes: 0, days: '01234' } });
  await dugme(p, 'Ayarlar').click();
  await dugme(p, 'Yedek al').click();
  await p.getByText('Yedek kaydedildi').waitFor();
  await cagir(p, 'settings', { theme: 'mor', fontId: 7 });
  assert.deepEqual([(await ayar(p)).theme, (await ayar(p)).fontId], ['dark', 'inter'], 'bozuk değer son seçimi bozmaz');
  const once = await ayar(p);
  await dugme(p, 'Yedekten dön').click();
  await dugme(p, 'Bu yedeğe dön').click();
  await p.getByText('Yedekteki kayıtlara dönüldü').waitFor();
  assert.deepEqual(await ayar(p), once);
  fs.rmSync(dosya, { force: true });
});
fs.rmSync(kasa, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

await dene('dört yazı tipinin iki kesiti de programdan yüklenir, ağa çıkılmaz', { ornek: false }, async ({ p, app }) => {
  // Bilgisayarın ağı kapalı olsa da değişmez: dışarı giden her istek burada sayılır.
  await app.evaluate(({ session }) => {
    const d = globalThis as { disari?: string[] };
    d.disari = [];
    session.defaultSession.webRequest.onBeforeRequest((x, yanit) => { const ic = /^(asistan|devtools|data|blob):/.test(x.url); if (!ic) d.disari!.push(x.url); yanit({ cancel: !ic }); });
  });
  for (const [id, aile] of Object.entries(AILE)) {
    await cagir(p, 'settings', { fontId: id });
    await olunca(() => gorunen(p).then((x) => x[3]), aile);
    // Türkçe harflerin bir bölümü ikinci kesittedir.
    const yuklu = await p.evaluate(async (ad) => {
      await document.fonts.load(`600 14px "${ad}"`, 'İı Şş Ğğ Çç Öö Üü 09:35 #142');
      return [...document.fonts].filter((f) => f.family.replaceAll('"', '') === ad).map((f) => f.status);
    }, aile);
    assert.deepEqual(yuklu, ['loaded', 'loaded'], aile);
    // Harf yazı tipinde yoksa yedek aile çizer: iki farklı yedekle aynı genişlik, harfin yazı tipinden geldiğini gösterir.
    const eksik = await p.evaluate((ad) => {
      const c = document.createElement('canvas').getContext('2d')!;
      const en = (harf: string, yedek: string) => { c.font = `400 40px "${ad}", ${yedek}`; return c.measureText(harf).width; };
      return [...'İıŞşĞğÇçÖöÜü0935:#142·–’'].filter((x) => en(x, 'monospace') !== en(x, 'serif'));
    }, aile);
    assert.deepEqual(eksik, [], aile);
  }
  assert.deepEqual(await app.evaluate(() => (globalThis as { disari?: string[] }).disari), []);
});

await dene('Hızlı ekle’de renkler her yazı tipinde yazının tam altındadır', { ornek: true }, async ({ p }) => {
  const CUMLE = 'yarın 14:00 Batarya toplantısı 45 dk @Ölçüm odası';
  await p.keyboard.press('Control+n');
  await p.keyboard.type(CUMLE);
  await p.locator('.marks mark').first().waitFor();
  for (const fontId of FONTS) {
    await cagir(p, 'settings', { fontId });
    await p.evaluate(() => document.fonts.ready);
    await otur(p);
    const [kutu, isaret, metin] = await p.evaluate(() => {
      const kap = document.querySelector('.marks')!, alan = kap.parentElement!.querySelector('input')!, s = getComputedStyle(alan), c = document.createElement('canvas').getContext('2d')!;
      c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      c.letterSpacing = s.letterSpacing;
      const r = document.createRange();
      r.selectNodeContents(kap);
      return [c.measureText(alan.value).width, r.getBoundingClientRect().width, alan.value] as const;
    });
    assert.equal(metin, CUMLE, 'yazılan metin kalır');
    assert.ok(Math.abs(kutu - isaret) < 1.5, `${fontId}: yazı ${kutu}, renkler ${isaret}`);
  }
});

const git = await sahteGitLab();
await dene('yazı tipi değişince GitLab çubuklarının yazısı pencere boyutlanmadan yeniden ölçülür', { ornek: false, saat: '2026-12-23T09:50:05', en: 1440 }, async ({ p }) => {
  ekibiKur(git);
  await cagir(p, 'connectGitLab', `${git.url}/ekip/isler`, ANAHTAR);
  await arkadaOkundu(p, git);
  await dugme(p, 'GitLab').click();
  await dugme(p, 'Bana özel').click();
  await p.locator('.gl-job.bar').first().waitFor();
  for (const fontId of ['source-sans-3', 'manrope', 'dm-sans', 'inter', 'current']) {
    await cagir(p, 'settings', { fontId });
    await p.evaluate(() => document.fonts.ready);
    await otur(p);
    // Numara, ad ve tarih çubuğun dışına taşmaz, yanındaki yazı kesilmez.
    const tasan = await p.locator('.gl-job.bar').evaluateAll((l) => l.flatMap((x) => {
      const r = x.getBoundingClientRect();
      return [...x.querySelectorAll<HTMLElement>('.gl-in>*')].filter((y) => y.getBoundingClientRect().right > r.right + 1).map((y) => `${x.getAttribute('data-iid')}: ${y.className}`)
        .concat([...x.querySelectorAll<HTMLElement>('.gl-due,.gl-num')].filter((y) => y.scrollWidth > y.clientWidth + 1 && getComputedStyle(y).display !== 'inline').map((y) => `${x.getAttribute('data-iid')}: kesik ${y.textContent}`));
    }));
    assert.deepEqual(tasan, [], fontId);
  }
});

await dene('küçük pencereler ve hatırlatma aynı görünümdedir, geçiş yazılanı ve uyarıyı bozmaz', { ornek: false, saat: '2026-12-21T09:55:00' }, async (u) => {
  const { p } = u;
  await cagir(p, 'settings', { theme: 'light', fontId: 'dm-sans' });
  await komut(p, { type: 'meeting.add', title: 'Şema incelemesi', projectId: null, day: '2026-12-21', start: 600, duration: 30 });
  const kart = await pencere(u, 'reminder.html');
  await kart.getByText('Şema incelemesi').waitFor();
  const hizli = await kucukPencere(u), alan = hizli.getByLabel('Başlık', { exact: true });
  await alan.fill('Ölçümü yinele');
  const ZEMIN = (x: string[], renk: string) => [x[0], x[1], renk, x[3]] as string[];
  for (const pen of [kart, hizli]) await olunca(() => gorunen(pen), ZEMIN([...ACIK, AILE['dm-sans']], 'rgb(255, 255, 255)'));

  // Ana pencerede de yarım bir kayıt dururken öbür temaya geçilir.
  await p.keyboard.press('Control+n');
  await p.keyboard.type('Raporun ilk bölümü');
  for (let i = 0; i < 7; i++) await p.keyboard.press('ArrowLeft');
  await hizli.evaluate(() => (document.activeElement as HTMLInputElement).setSelectionRange(3, 6));
  const imlec = (pen: Page) => pen.evaluate(() => { const x = document.activeElement as HTMLInputElement; return [x.value, x.selectionStart, x.selectionEnd]; });
  const once = [await imlec(p), await imlec(hizli), await kayitlar(p), u.app.windows().length];
  // Kart açılışta bir kez çalar. Görünüm değişince yeniden çalmamalı.
  await kart.evaluate(() => { (window as any).calan = 0; const S = window.AudioContext; window.AudioContext = class extends S { constructor() { super(); (window as any).calan++; } }; });
  await cagir(p, 'settings', { theme: 'dark', fontId: 'manrope' });
  for (const pen of [kart, hizli]) await olunca(() => gorunen(pen), ZEMIN([...KOYU, AILE.manrope], 'rgb(23, 28, 37)'));
  await olunca(() => gorunen(p), [...KOYU, AILE.manrope]);
  assert.deepEqual([await imlec(p), await imlec(hizli), await kayitlar(p), u.app.windows().length], once);
  assert.equal(await kart.evaluate(() => (window as any).calan), 0);
  const zeminler = await u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getBackgroundColor().toLowerCase()).sort());
  assert.deepEqual(zeminler, ['#0e1117', '#171c25', '#171c25'], 'pencerenin kendi zemini de değişir');
});
await git.kapat();
