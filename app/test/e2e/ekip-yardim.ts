// GitLab sekmesinin denemeleri: sahte sunucuya bağlı gerçek pencere ve ekranda görünenin okunması.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { SAAT, type OrnekIs } from '../ekip-ornek.ts';
import { ANAHTAR, ekibiKur, sahteGitLab } from '../sahte-gitlab.ts';
import { ac, arkadaOkundu, cikti, dugme, temiz, type Acilis, type Uygulama } from './yardim.ts';

export const git = await sahteGitLab();
/** Kayıtların klasörü deneme boyunca aynıdır, program kapatılıp yeniden açılabilir. */
export async function dene(ad: string, is: (u: Uygulama) => Promise<void>, { isler, ...acilis }: Acilis & { isler?: OrnekIs[] } = {}) {
  await test(ad, async () => {
    ekibiKur(git, isler);
    const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-ekip-'));
    const u = await ac({ ornek: false, saat: SAAT, en: 1440, boy: 1000, klasor, ...acilis });
    try {
      await is(u);
      await temiz(u);
      assert.deepEqual(git.istekler.filter((x) => x.yontem !== 'GET'), [], 'GitLab’a yazan istek yok');
    } catch (hata) {
      // Neyin takıldığı görüntüden anlaşılsın.
      await cek(u.p, 'ekip-takilan').catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
      fs.rmSync(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
}
/** Programı kapatıp aynı kayıtlarla yeniden açar. */
export async function yeniden(u: Uygulama, acilis: Acilis = {}) {
  await temiz(u);
  await u.kapat();
  Object.assign(u, await ac({ ornek: false, saat: SAAT, en: 1440, boy: 1000, klasor: u.klasor, ...acilis }));
}
export const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });

/** `bekle` kapalıyken arkadaki ilk ekip okuması beklenmez. */
export async function baglan(p: Page, anahtar = ANAHTAR, bekle = true) {
  await dugme(p, 'Ayarlar').click();
  await p.getByLabel('İş listesinin adresi').fill(`${git.url}/ekip/isler/-/issues`);
  await p.getByLabel('Erişim anahtarı', { exact: true }).fill(anahtar);
  await p.keyboard.press('Enter');
  await p.getByText('Son okuma').waitFor();
  if (bekle) await arkadaOkundu(p, git);
}
/** Sekmeyi açar, yorumlar da okununcaya kadar bekler. */
export async function sekme(p: Page) {
  await dugme(p, 'GitLab').click();
  await okundu(p);
}
export const okundu = (p: Page) => p.locator('.gl-read').getByText('Son okuma').waitFor();
/** Yenile düğmesine basar, yeni bilgi gelince döner. */
export async function yenile(p: Page) {
  const once = git.istekler.length;
  await dugme(p, 'Yenile').click();
  for (let i = 0; i < 80 && git.istekler.length === once; i++) await new Promise((r) => setTimeout(r, 25));
  assert.ok(git.istekler.length > once, 'yenileme sunucuya sordu');
  await okundu(p);
}
export const kisiler = (p: Page) => p.getByRole('dialog', { name: 'Kişiler' });
export const ayrinti = (p: Page) => p.locator('.gl-card');
/** Yalnız verilen kişileri seçer. */
export async function sec(p: Page, ...adlar: string[]) {
  await dugme(p, /^Kişiler/).click();
  const menu = kisiler(p);
  if (await dugme(menu, 'Tümünü seç').isVisible()) await dugme(menu, 'Tümünü seç').click();
  if (adlar.length) await dugme(menu, 'Seçimi kaldır').click();
  for (const ad of adlar) await menu.locator('.gl-pick', { hasText: ad }).click();
  await p.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
}
export const herkes = (p: Page) => sec(p);

/** Çizelgede her kişi: adı, rozetleri ve işleri. Kişi o işte yalnız etiketlendiyse numaranın yanında @ durur. */
export const cizelge = (p: Page) => p.locator('.gl-group').evaluateAll((l) => l.map((g) => [
  g.querySelector('.gl-about b')!.textContent,
  [...g.querySelectorAll('.gl-chip')].map((x) => x.textContent).join(', '),
  [...g.querySelectorAll<HTMLElement>('.gl-job')].map((x) => `#${x.dataset.iid}${x.querySelector('.gl-at') ? '@' : ''}`).join(' '),
]));
/** Tüm işler’in satırları, sırasıyla. */
export const liste = (p: Page) => p.locator('.gl-line:not(.heads)').evaluateAll((l) => l.map((x) => `#${(x as HTMLElement).dataset.iid}`).join(' '));
/** Sağ üstteki sayılar: “10 farklı iş 2 geciken”. */
export const sayilar = async (p: Page) => (await p.locator('.gl-sums').innerText()).replace(/\s+/g, ' ').trim();
/** Bir işin çubuğu. Aynı iş birkaç kişide olabilir. */
export const cubuk = (p: Page, iid: number, ad?: string) => (ad ? p.locator('.gl-group', { hasText: ad }) : p).locator(`.gl-job[data-iid="${iid}"]`);
/** Üzerine gelince çıkan kutu. */
export const kutu = (p: Page) => p.locator('.gl-tip');
