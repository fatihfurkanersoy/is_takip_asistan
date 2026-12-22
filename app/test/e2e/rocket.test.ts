// Rocket.Chat mesajları: bağlantısı yapıştırılan mesajın saklanması ve metninin gelmesi. Sunucu sahtedir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { JETON, KULLANICI, sahteMesaj, sahteRocket } from '../sahte-rocket.ts';
import { ac, cikti, dugme, type Uygulama } from './yardim.ts';

const rc = await sahteRocket();

async function dene(ad: string, is: (u: Uygulama) => Promise<void>) {
  await test(ad, async () => {
    rc.sifirla();
    const u = await ac({ ornek: false });
    try {
      await projeEkle(u.p, 'Motor ECU');
      await is(u);
      assert.deepEqual(u.hatalar, []);
      assert.deepEqual(rc.istekler.filter((x) => x.yontem !== 'GET'), [], 'Rocket.Chat’e yazan bir istek çıkmaz');
    } catch (hata) {
      await cek(u.p, 'takilan').catch(() => {});
      throw hata;
    } finally {
      await u.kapat();
    }
  });
}
const cek = (p: Page, ad: string) => p.screenshot({ path: path.join(cikti, `${ad}.png`) });
async function projeEkle(p: Page, ad: string) {
  await dugme(p, 'Projeler').click();
  await dugme(p, 'Proje ekle').click();
  await p.getByLabel('Proje adı').fill(ad);
  await p.keyboard.press('Enter');
  await p.getByRole('heading', { name: ad }).waitFor();
}
async function projeyeGit(p: Page, ad: string) {
  await dugme(p, 'Projeler').click();
  await p.locator('.tile', { hasText: ad }).locator('.phead').click();
  await p.getByRole('heading', { name: ad }).waitFor();
}
/** Kullanıcının panosuna dokunmadan yapıştırır. */
const yapistir = (p: Page, metin: string) => p.evaluate((metin) => {
  const veri = new DataTransfer();
  veri.setData('text/plain', metin);
  (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: veri, bubbles: true, cancelable: true }));
}, metin);
async function baglan(p: Page) {
  await p.getByLabel('Rocket.Chat adresi').fill(rc.bag('herhangi'));
  await p.getByLabel('Kullanıcı kimliği').fill(KULLANICI);
  await p.getByLabel('Anahtar (token)').fill(JETON);
  await p.getByLabel('Anahtar (token)').press('Enter');
  await p.getByText('Yalnız sakladığın mesajlar okunur').waitFor();
}
const mesajlar = (p: Page) => p.locator('.remarks .quote');

await dene('mesajın yalnız bağlantısı yapıştırılınca metni, gönderen ve günü kendiliğinden gelir', async ({ p, klasor }) => {
  rc.mesajlar.mesaj1 = sahteMesaj('mesaj1', 'Test düzeneği hazır.\nYarın 10’da başlıyoruz.');
  await dugme(p, 'Ayarlar').click();
  await cek(p, 'ayarlar-rocket');
  await baglan(p);
  await p.getByText('deneme').waitFor();
  await cek(p, 'ayarlar-rocket-bagli');
  await projeyeGit(p, 'Motor ECU');
  await dugme(p, 'Mesaj ekle').click();
  await p.getByRole('heading', { name: 'Motor ECU için mesaj sakla' }).waitFor();
  await yapistir(p, ` ${rc.bag('mesaj1')} `);
  await p.getByRole('heading', { name: 'Motor ECU için mesaj sakla' }).waitFor({ state: 'detached' });
  await mesajlar(p).getByText('Test düzeneği hazır.').waitFor();
  assert.match((await mesajlar(p).textContent())!, /Yarın 10’da başlıyoruz\.”\s*Ahmet Yılmaz · 18 Aralık · Mesaja git/);
  await cek(p, 'rocket-mesaj');
  const dosyalar = (fs.readdirSync(klasor, { recursive: true }) as string[]).map((ad) => path.join(klasor, ad)).filter((yol) => fs.statSync(yol).isFile());
  assert.ok(dosyalar.some((yol) => yol.endsWith('rocket-chat.anahtar')));
  for (const yol of dosyalar) {
    let icerik = Buffer.alloc(0);
    try { icerik = fs.readFileSync(yol); } catch { /* Chromium’un kilitli dosyası */ }
    assert.ok(!icerik.includes(JETON), yol);
  }
});

await dene('proje sayfasında Ctrl+V bağlantıyı formu açmadan saklar, bağlanınca metni dolar', async ({ p }) => {
  rc.mesajlar.mesaj2 = sahteMesaj('mesaj2', 'Pompa kartı yolda.');
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await yapistir(p, 'Buraya ait olmayan bir metin');
  assert.equal(await mesajlar(p).count(), 0);
  await yapistir(p, rc.bag('mesaj2', 'group/pompa'));
  await mesajlar(p).getByText('Rocket.Chat mesajı').waitFor();
  await cek(p, 'rocket-bekleyen');
  await yapistir(p, rc.bag('mesaj2', 'group/pompa'));
  await p.getByText('Bu mesaj bu projede zaten saklı.').waitFor();
  assert.equal(await mesajlar(p).count(), 1);
  // Metnin neden gelmediği ve nereden bağlanacağı mesajın yanında yazar.
  await mesajlar(p).getByRole('button', { name: 'Rocket.Chat’i bağla' }).click();
  await baglan(p);
  await projeyeGit(p, 'Motor ECU');
  await mesajlar(p).getByText('Pompa kartı yolda.').waitFor();
});

await dene('okunamayan mesaj nedenini söyler, yeniden denenebilir', async ({ p }) => {
  await dugme(p, 'Ayarlar').click();
  await baglan(p);
  await projeyeGit(p, 'Motor ECU');
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await yapistir(p, rc.bag('mesaj3'));
  await mesajlar(p).getByText('Metni okunamadı').waitFor();
  await cek(p, 'rocket-okunamayan');
  rc.mesajlar.mesaj3 = sahteMesaj('mesaj3', 'Geri geldi.');
  await mesajlar(p).getByRole('button', { name: 'Yeniden dene' }).click();
  await mesajlar(p).getByText('Geri geldi.').waitFor();
});

await dene('metni gelmeyen mesajın metni yanındaki düğmeyle elle yazılır', async ({ p }) => {
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await yapistir(p, rc.bag('mesaj5'));
  await mesajlar(p).getByRole('button', { name: 'Metnini yaz' }).click();
  assert.equal(await p.getByLabel('Bağlantı ya da kimlik').inputValue(), rc.bag('mesaj5'));
  // Panoda hâlâ bağlantı durabilir, mesajın metni sanılmaz.
  await p.getByLabel('Mesaj ya da bağlantısı').focus();
  await yapistir(p, rc.bag('mesaj5'));
  await p.getByText('Bu mesaj bu projede zaten saklı.').waitFor();
  await p.getByLabel('Mesaj ya da bağlantısı').fill('Kablolar geldi.');
  await p.getByLabel('Gönderen').fill('Eda');
  await dugme(p, 'Sakla').click();
  await mesajlar(p).getByText('“Kablolar geldi.”').waitFor();
  assert.equal(await mesajlar(p).count(), 1);
});

await dene('elle yazılan mesajın yanındaki bağlantı ayrılır, metni değişmez', async ({ p }) => {
  await dugme(p, 'Mesaj ekle').click();
  await p.getByLabel('Mesaj ya da bağlantısı').fill(`Toplantı 14’te ${rc.bag('mesaj4')}`);
  await p.getByLabel('Gönderen').fill('Eda');
  await dugme(p, 'Sakla').click();
  await mesajlar(p).getByText('“Toplantı 14’te”').waitFor();
  assert.match((await mesajlar(p).textContent())!, /Eda · \d+ \S+ · Mesaja git/);
});

await rc.kapat();
