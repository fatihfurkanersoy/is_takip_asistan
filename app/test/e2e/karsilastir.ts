// Uygulamayı onaylanan taslağın kendisiyle, aynı altı projeli haftada piksel piksel karşılaştırır.
// Çalıştır: node scripts/derle.ts && node test/e2e/karsilastir.ts   → test/e2e/cikti/{taslak,uygulama,fark}-<ad>.png
// Taslak ya da ekran değiştiyse sonuna --yaz ekle: Docs/Tasarim/Ekranlar ve Docs/Uygulama görselleri de yenilenir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import electronYolu from 'electron';
import { _electron, type Page } from 'playwright-core';
import { KOPYA } from '../../scripts/tasarim.ts';
import { taslakAc } from './taslak.ts';
import { boyut, cikti, dugme, kok, type Uygulama } from './yardim.ts';

const EKRANLAR = path.join(kok, '../Docs/Tasarim/Ekranlar'), UYGULAMA = path.join(kok, '../Docs/Uygulama'), yaz = process.argv.includes('--yaz');
/** Belgelerde uygulamanın kendisi görünen ekranlar. */
const BELGE: Record<string, string> = { 'odak-hafta': 'plan', takvim: 'takvim' };
/** Aynı adım hem taslakta hem uygulamada çalışır, düğme adları ikisinde de aynıdır. Takvim 1.2.0’da; Planım, proje sayfası ve Hızlı ekle 1.3.0’da taslaktan bilerek ayrıldı, farkları yüksek çıkar. */
const yol: Record<string, { en?: number; git?: (p: Page) => Promise<unknown> }> = {
  plan: {},
  bekleyenler: { git: (p) => p.getByRole('button', { name: /^Bekleyenler/ }).click() },
  odak: { git: (p) => dugme(p, 'Odaklan, 40 A koruma testini yap').first().click() },
  'odak-hafta': { git: async (p) => { await dugme(p, 'Odaklan, Eda ile şemayı incele').first().click(); await dugme(p, 'Hafta planı').first().click(); } },
  projeler: { git: (p) => dugme(p, 'Projeler').click() },
  'motor-ecu': { git: async (p) => { await dugme(p, 'Projeler').click(); await p.locator('.phead', { hasText: 'Motor ECU' }).click(); } },
  // Uygulama aylık açılır, taslakta yalnız hafta vardır.
  takvim: { git: async (p) => { await dugme(p, 'Takvim').first().click(); for (const x of await dugme(p, 'Hafta').all()) await x.click(); } },
  'hizli-ekle': { git: async (p) => { await dugme(p, 'Hızlı ekle').click(); await p.locator('.iz select').first().selectOption({ label: 'Motor ECU' }); } },
  dar: { en: 375 },
};

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-karsilastir-'));
fs.writeFileSync(path.join(gecici, 'index.cjs'), `const { app, BrowserWindow } = require('electron');
app.whenReady().then(() => {
  const win = new BrowserWindow({ x: -4000, y: -4000, show: false, skipTaskbar: true, webPreferences: { backgroundThrottling: false } });
  void win.loadURL('about:blank');
  win.showInactive();
});`);
const tarayici = await _electron.launch({ executablePath: electronYolu as unknown as string, args: [path.join(gecici, 'index.cjs')] });

/** Pencereyi sayfanın tamamı görünecek kadar uzatıp uygulamanın görselini yazar. 10.00 toplantısının kartı da o sırada açıktır. */
async function belgeyeKoy(u: Uygulama, ad: string, en: number) {
  await boyut(u.app, en, await u.p.evaluate(() => Math.ceil(document.querySelector('.page')!.getBoundingClientRect().bottom)));
  await u.p.waitForTimeout(200);
  await u.p.screenshot({ path: path.join(UYGULAMA, `${ad}.png`) });
  await u.app.windows().find((w) => w.url().endsWith('reminder.html'))!.screenshot({ path: path.join(UYGULAMA, 'hatirlatma.png') });
}

/** Taslağı verilen genişlikte açıp istenen ekrana gider. Kenar boşluğu alınır, dış çerçeve görselde kalır. */
async function taslakCiz(en: number, git?: (p: Page) => Promise<unknown>) {
  const p = await tarayici.firstWindow();
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.setViewportSize({ width: en, height: 900 });
  await p.goto(pathToFileURL(KOPYA).href);
  await p.addStyleTag({ content: 'body{padding:0!important}::-webkit-scrollbar{display:none}' });
  await git?.(p);
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await p.mouse.move(0, 0);
  await p.waitForTimeout(200);
  return p.locator('.iz').screenshot();
}

try {
  for (const [ad, { en = 1024, git }] of Object.entries(yol)) await karsilastir(ad, en, git);
} finally {
  await tarayici.close();
  fs.rmSync(gecici, { recursive: true, force: true });
}

async function karsilastir(ad: string, en: number, git?: (p: Page) => Promise<unknown>) {
  const tasarim = await taslakCiz(en, git), boy = tasarim.readUInt32BE(20) - 2;
  fs.writeFileSync(path.join(cikti, `taslak-${ad}.png`), tasarim);
  if (yaz) fs.writeFileSync(path.join(EKRANLAR, `${ad}.png`), tasarim);
  // Taslağın bir piksellik dış çerçevesi pencerede yoktur, karşılaştırma onun içinden başlar.
  const u = await taslakAc({ en: en - 2, boy: Math.min(boy, 1000) });
  try {
    await git?.(u.p);
    await boyut(u.app, en - 2, boy);
    // Bildirim ve kaydırma çubuğu ölçüye girmez, düğmede kalan klavye odağı da.
    await u.p.evaluate(() => {
      for (const x of document.querySelectorAll<HTMLElement>('.toast')) x.style.display = 'none';
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await u.p.mouse.move(0, 0);
    await u.p.waitForTimeout(300);
    const uygulama = await u.p.screenshot();
    fs.writeFileSync(path.join(cikti, `uygulama-${ad}.png`), uygulama);
    const { fark, oran, satirlar } = await u.p.evaluate(async ([a, b]) => {
      const oku = async (veri: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${veri}`;
        await img.decode();
        const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d')!;
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, img.width, img.height);
      };
      const [p, q] = [await oku(a!), await oku(b!)], w = q.width, h = q.height;
      const c = document.createElement('canvas'), x = c.getContext('2d')!;
      c.width = w; c.height = h;
      const out = x.createImageData(w, h), satir = new Array<number>(h).fill(0);
      let n = 0;
      for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
        const s = ((i + 1) * p.width + j + 1) * 4, t = (i * q.width + j) * 4, o = (i * w + j) * 4;
        const d = Math.max(Math.abs(p.data[s]! - q.data[t]!), Math.abs(p.data[s + 1]! - q.data[t + 1]!), Math.abs(p.data[s + 2]! - q.data[t + 2]!));
        const g = (p.data[s]! + p.data[s + 1]! + p.data[s + 2]!) / 6;
        out.data[o] = d > 24 ? 255 : g; out.data[o + 1] = d > 24 ? 40 : g; out.data[o + 2] = d > 24 ? 90 : g; out.data[o + 3] = 255;
        if (d > 24) { n++; satir[i]!++; }
      }
      x.putImageData(out, 0, 0);
      // Farkın toplandığı yatay şeritler.
      const serit: string[] = [];
      for (let i = 0; i < h; i += 40) { const k = satir.slice(i, i + 40).reduce((s, v) => s + v, 0); if (k > 60) serit.push(`${i}:${k}`); }
      return { fark: c.toDataURL('image/png').split(',')[1]!, oran: ((n / (w * h)) * 100).toFixed(2), satirlar: serit.join(' ') };
    }, [tasarim.toString('base64'), uygulama.toString('base64')]);
    fs.writeFileSync(path.join(cikti, `fark-${ad}.png`), Buffer.from(fark, 'base64'));
    console.log(ad.padEnd(12), `${en - 2}×${boy}`, `%${oran}`, satirlar);
    if (yaz && BELGE[ad]) await belgeyeKoy(u, BELGE[ad], en - 2);
  } finally {
    await u.kapat();
  }
}
