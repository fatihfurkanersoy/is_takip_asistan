// Açık tema okunur mu, yazı tipleri ve boyutlar ekranlara sığıyor mu? Bütün ekranlar gezilir, her yazı arkasındaki zeminle ölçülür.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { ACCENTS, FONTS } from '../../src/core/settings.ts';
import { ANAHTAR, ekibiKur, sahteGitLab } from '../sahte-gitlab.ts';
import { solukYazilar } from './okunur.ts';
import { taslakAc } from './taslak.ts';
import { arkadaOkundu, boyut, buyudu, cagir, dugme, gunlukAc, komut, otur, type Uygulama } from './yardim.ts';

const git = await sahteGitLab();
async function dene(ad: string, ac: () => Promise<Uygulama>, is: (u: Uygulama) => Promise<void>) {
  await test(ad, async () => {
    const u = await ac();
    try {
      await is(u);
      assert.deepEqual(u.hatalar, []);
    } finally {
      await u.kapat();
    }
  });
}
const ISI = '40 A koruma testini yap', CUMLE = 'yarın 14:00 Batarya toplantısı 45 dk @Ölçüm odası';
const kapat = async (p: Page) => { await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); };
/** Ekranlar ve açılan paneller, sırayla. */
const EKRANLAR: readonly (readonly [string, (p: Page) => Promise<unknown>])[] = [
  ['Planım', (p) => dugme(p, 'Planım').click()],
  ['Odak', (p) => dugme(p, `Odaklan, ${ISI}`).first().click()],
  ['Odak kartı', (p) => dugme(p, 'Hafta planı').first().click()],
  ['Hızlı ekle', async (p) => { await p.keyboard.press('Control+n'); await p.keyboard.type(CUMLE); }],
  ['Bitirme formu', async (p) => { await kapat(p); await dugme(p, `Tamamla, ${ISI}`).first().click(); }],
  ['Projeler', async (p) => { await kapat(p); await dugme(p, 'Projeler').click(); }],
  ['Proje', (p) => p.locator('.tile .phead').nth(1).click()],
  ['Takvim', (p) => dugme(p, 'Takvim').first().click()],
  ['Takvim haftası', (p) => dugme(p, 'Hafta').click()],
  ['Çalışma Günlüğü', (p) => dugme(p, 'Çalışma Günlüğü').first().click()],
  ['İstatistikler', (p) => dugme(p, 'İstatistikler').click()],
  ['GitLab', (p) => dugme(p, 'GitLab').first().click()],
  ['Ayarlar', (p) => dugme(p, 'Ayarlar').click()],
  ['Arama', async (p) => { await p.keyboard.press('Control+k'); await p.keyboard.type('test'); }],
];
async function gez(p: Page, bak: (ad: string) => Promise<void>) {
  for (const [ad, ac] of EKRANLAR) {
    await ac(p);
    await otur(p);
    await bak(ad);
  }
  await kapat(p);
  await dugme(p, 'Planım').click();
  await komut(p, { type: 'focus.set', id: null });
}
async function bagli() {
  ekibiKur(git);
  const u = await taslakAc();
  await cagir(u.p, 'connectGitLab', `${git.url}/ekip/isler`, ANAHTAR);
  await arkadaOkundu(u.p, git);
  await cagir(u.p, 'settings', { theme: 'light', fontId: 'dm-sans' });
  return u;
}

await dene('açık temada her ekranın yazısı zemininden en az 4,5 kat ayrılır', bagli, async ({ p }) => {
  await gez(p, async (ad) => {
    await p.mouse.move(0, 0);
    assert.deepEqual(await solukYazilar(p), [], ad);
  });
});

await dene('yedi vurgu renginin her biri açık temada okunur', bagli, async ({ p }) => {
  for (const accent of ACCENTS) {
    await cagir(p, 'settings', { accent });
    await otur(p);
    assert.deepEqual(await solukYazilar(p), [], accent);
    // Fare üstündeki ana düğme ve seçili gün.
    await dugme(p, 'Hızlı ekle').first().hover();
    assert.deepEqual(await solukYazilar(p), [], `${accent}, fare üstündeyken`);
  }
});

await dene('örnek günlük ve dolu haftalar açık temada okunur', () => gunlukAc({}), async ({ p }) => {
  await cagir(p, 'settings', { theme: 'light', fontId: 'dm-sans' });
  await p.keyboard.press('4');
  await p.locator('[data-day]').first().waitFor();
  assert.deepEqual(await solukYazilar(p), []);
});

/** Sayfanın ya da bir düğmenin dışına taşan, kesilen yerler. */
const tasanlar = (p: Page) => p.evaluate(() => {
  const { left, right } = (document.querySelector('.scroll') ?? document.documentElement).getBoundingClientRect(), sonuc: string[] = [];
  for (const e of document.querySelectorAll<HTMLElement>('.iz :is(button,select,h1,h2,h3)')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !e.checkVisibility({ opacityProperty: true }) || e.closest('.gl-plan,.gl-chart,.gl-body,.capped,[data-scroll]')) continue;
    if (e.closest('.scroll') && (r.right > right + 1 || r.left < left - 1)) sonuc.push(`dışarıda: ${e.textContent!.trim().slice(0, 40)}`);
    const st = getComputedStyle(e);
    if (e.matches('.solid,.ghost,.mini,.link') && e.scrollWidth > e.clientWidth + 1 && st.overflow !== 'visible' && st.textOverflow !== 'ellipsis') sonuc.push(`kesik: ${e.textContent!.trim().slice(0, 40)}`);
  }
  return sonuc;
});
const KUTULAR = [[420, 800], [710, 800], [711, 800], [1270, 720], [1920, 1080]] as const;
for (const fontId of FONTS) {
  await dene(`${fontId}: ekranlar her genişlikte ve boyutta sığar`, bagli, async (u) => {
    const { p } = u;
    await cagir(p, 'settings', { fontId, theme: fontId === 'inter' ? 'dark' : 'light' });
    for (const [en, boy] of KUTULAR) {
      await boyut(u.app, en, boy);
      await gez(p, async (ad) => assert.deepEqual(await tasanlar(p), [], `${ad}, ${en} px`));
    }
  });
}
await dene('yazı büyüyünce de ekranlar sığar', bagli, async (u) => {
  const { p } = u;
  for (const textSize of [110, 155, 250] as const) {
    await cagir(p, 'settings', { textSize });
    await buyudu(u, p, textSize);
    // Pencere aynı kalır, yazı büyüdükçe sayfaya kalan yer küçülür.
    for (const [en, boy] of [[1270, 720], [1920, 1080]] as const) {
      await boyut(u.app, Math.round(en / textSize * 100), Math.round(boy / textSize * 100));
      await gez(p, async (ad) => assert.deepEqual(await tasanlar(p), [], `${ad}, %${textSize}, ${en} px`));
    }
  }
});
await git.kapat();
