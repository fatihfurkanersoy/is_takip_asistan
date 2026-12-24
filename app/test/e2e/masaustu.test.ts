// Hatırlatma kartı, tepsi ve her yerden hızlı ekleme. Pencereler ekranın dışında açılır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { ac, cikti, dugme, kayitlar, type Uygulama } from './yardim.ts';

async function dene(ad: string, secenek: Parameters<typeof ac>[0], is: (u: Uygulama) => Promise<void>) {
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
/** Kullanıcının kendi kayıtlarına doğrudan komut gönderir. */
const komut = (p: Page, c: object) => p.evaluate((x) => (window as any).asistan.call('run', x), c);
const toplanti = (p: Page, title: string, start: number, ek: object = {}) =>
  komut(p, { type: 'meeting.add', title, projectId: null, day: '2026-12-21', start, duration: 30, ...ek });
async function pencere(u: Uygulama, sayfa: string) {
  for (let i = 0; i < 160; i++) {
    const p = u.app.windows().find((w) => w.url().endsWith(sayfa));
    if (p) {
      p.setDefaultTimeout(4000);
      p.on('pageerror', (e) => u.hatalar.push(String(e)));
      return p;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error(sayfa + ' penceresi açılmadı');
}
const kapandi = async (u: Uygulama, sayfa: string) => {
  for (let i = 0; i < 60 && u.app.windows().some((w) => w.url().endsWith(sayfa)); i++) await new Promise((r) => setTimeout(r, 50));
  return !u.app.windows().some((w) => w.url().endsWith(sayfa));
};
const gorunur = (u: Uygulama) => u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.webContents.getURL().split('/').pop()!, w.isVisible()] as const));

await dene('10 dakika kala tek kart çıkar, ertelenince kapanır', { ornek: false, saat: '2026-12-21T09:49:56' }, async (u) => {
  await toplanti(u.p, 'Batarya toplantısı', 600, { place: 'Toplantı odası 2' });
  assert.equal(u.app.windows().length, 1, 'henüz erken');
  const kart = await pencere(u, 'reminder.html');
  await kart.getByText('10 dk sonra').waitFor();
  assert.equal(await kart.locator('.ping').count(), 1);
  await kart.getByText('Toplantı odası 2').waitFor();
  await kart.waitForTimeout(250);
  await kart.screenshot({ path: path.join(cikti, 'hatirlatma.png') });
  await dugme(kart, '5 dk sonra').click();
  assert.ok(await kapandi(u, 'reminder.html'));
});

await dene('karta tıklayınca toplantı takvimde açılır', { ornek: false, saat: '2026-12-21T09:55:00' }, async (u) => {
  await toplanti(u.p, 'Şema incelemesi', 600);
  const kart = await pencere(u, 'reminder.html');
  await kart.getByText('Şema incelemesi').click();
  await u.p.getByRole('heading', { name: 'Takvim' }).waitFor();
  await u.p.getByRole('heading', { name: 'Şema incelemesi' }).waitFor();
  assert.ok(await kapandi(u, 'reminder.html'));
});

await dene('pencere kapanınca uygulama tepside kalır, bunu bir kez söyler', { ornek: false }, async (u) => {
  const kapat = () => u.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!.close());
  await kapat();
  const kart = await pencere(u, 'reminder.html');
  await kart.getByText('Asistan açık kaldı').waitFor();
  await kart.waitForTimeout(250);
  await kart.screenshot({ path: path.join(cikti, 'tepsi.png') });
  assert.deepEqual((await gorunur(u)).find(([ad]) => ad === 'index.html'), ['index.html', false]);
  await dugme(kart, 'Tamam').click();
  assert.ok(await kapandi(u, 'reminder.html'));
  await u.app.evaluate(({ app }) => app.emit('second-instance', {}, []));
  assert.deepEqual((await gorunur(u)).find(([ad]) => ad === 'index.html'), ['index.html', true]);
  await kapat();
  await u.p.waitForTimeout(400);
  assert.equal(u.app.windows().length, 1, 'ikinci kez açıklama çıkmaz');
});

/** Yazı büyüklüğü, yüzde. Windows’un kendi ölçeği sayılmaz. */
const buyukluk = async (u: Uygulama, p: Page) => {
  const ekran = await u.app.evaluate(({ screen, BrowserWindow }) => screen.getDisplayMatching(BrowserWindow.getAllWindows()[0]!.getBounds()).scaleFactor);
  return Math.round((await p.evaluate(() => devicePixelRatio)) / ekran * 100);
};
/** Seçilen boyut pencereye biraz sonra yansır. */
async function buyudu(u: Uygulama, p: Page, beklenen: number) {
  for (let i = 0; i < 60 && (await buyukluk(u, p)) !== beklenen; i++) await p.waitForTimeout(50);
  assert.equal(await buyukluk(u, p), beklenen);
}
/** Playwright’ın tuşları ana sürece uğramaz, bu yüzden Electron’un kendisiyle basılır. */
const ctrl = (u: Uygulama, keyCode: string) => u.app.evaluate(({ BrowserWindow }, tus) => {
  const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!;
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: tus, modifiers: ['control'] });
}, keyCode);
const kasa = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-yazi-'));

await dene('yazı boyutu ayardan ve klavyeden değişir', { ornek: false, klasor: kasa }, async (u) => {
  const { p } = u, kutu = p.getByLabel('Yazı boyutu');
  await dugme(p, 'Ayarlar').click();
  assert.equal(await kutu.locator('option:checked').textContent(), 'Otomatik, %100');
  await kutu.selectOption('140');
  await buyudu(u, p, 140);
  await ctrl(u, '-');
  await buyudu(u, p, 125);
  assert.equal(await kutu.inputValue(), '125', 'ayar ekranı klavyeyle değişeni de gösterir');
  await ctrl(u, '0');
  await buyudu(u, p, 100);
  assert.equal(await kutu.inputValue(), '0');
  await kutu.selectOption('155');
  await buyudu(u, p, 155);
});
await dene('seçilen yazı boyutu yeniden açılınca durur', { ornek: false, klasor: kasa }, (u) => buyudu(u, u.p, 155));
fs.rmSync(kasa, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

await dene('büyük ekranda yazı kendiliğinden büyür, küçük pencereler de sığar', { ornek: false, saat: '2026-12-21T09:55:00', ortam: { ASISTAN_EKRAN: '2560x1440' } }, async (u) => {
  await buyudu(u, u.p, 165);
  await dugme(u.p, 'Ayarlar').click();
  assert.equal(await u.p.getByLabel('Yazı boyutu').locator('option:checked').textContent(), 'Otomatik, %165');
  await toplanti(u.p, 'Şema incelemesi', 600);
  const kart = await pencere(u, 'reminder.html');
  await kart.getByText('Şema incelemesi').waitFor();
  await u.app.evaluate(({ app }) => app.emit('second-instance', {}, ['asistan', '--hizli']));
  const hizli = await pencere(u, 'quick.html');
  await hizli.getByRole('textbox').first().waitFor();
  for (const [p, en] of [[kart, 372], [hizli, 760]] as const) {
    await buyudu(u, p, 165);
    await p.waitForFunction((w) => Math.abs(innerWidth - w) <= 1, en);
    await p.waitForFunction(() => {
      const kutu = document.documentElement;
      return kutu.scrollWidth <= innerWidth && kutu.scrollHeight <= innerHeight + 1;
    });
  }
});

await dene('bir pencereye haber iletilemese de kayıt başarılı görünür, o pencere sonraki haberde toparlanır', { ornek: false }, async (u) => {
  await u.app.evaluate(({ app }) => app.emit('second-instance', {}, ['asistan', '--hizli']));
  const hizli = await pencere(u, 'quick.html'), baslik = hizli.getByLabel('Başlık', { exact: true });
  await baslik.waitFor();
  // Ana pencereye giden yol bozulur. Kaydı küçük pencere yapar, haberi yalnız ana pencere kaçırır.
  const yol = (bozuk: boolean) => u.app.evaluate(({ BrowserWindow }, bozuk) => {
    const { webContents } = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'))!;
    if (bozuk) webContents.send = () => { throw Error('Object has been destroyed'); };
    else delete (webContents as Partial<typeof webContents>).send;
  }, bozuk);
  await yol(true);
  await baslik.fill('Birinci iş');
  await hizli.keyboard.press('Enter');
  await hizli.getByText('Hafta planına eklendi').waitFor();
  assert.deepEqual(Object.values((await kayitlar(u.p)).tasks).map((t) => t.title), ['Birinci iş'], 'iş bir kez yazıldı');
  assert.equal(await u.p.getByText('Birinci iş').count(), 0);
  await yol(false);
  await komut(u.p, { type: 'task.add', title: 'İkinci iş', projectId: null });
  for (const ad of ['Birinci iş', 'İkinci iş']) await u.p.locator('.weekwork').getByText(ad).waitFor();
});

await dene('küçük pencereden yazılan toplantı ana pencerede görünür', { ornek: false }, async (u) => {
  await u.app.evaluate(({ app }) => app.emit('second-instance', {}, ['asistan', '--hizli']));
  const p = await pencere(u, 'quick.html');
  await p.getByLabel('Başlık', { exact: true }).fill('bugün 14:00 Kart revizyonu 45 dk');
  await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(cikti, 'kucuk-ekle.png') });
  await p.keyboard.press('Enter');
  await p.getByText('Toplantı eklendi').waitFor();
  await dugme(u.p, '14:00 Kart revizyonu').waitFor();
  assert.ok(await kapandi(u, 'quick.html'));
});
