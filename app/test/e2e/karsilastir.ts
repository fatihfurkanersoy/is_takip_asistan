// Uygulamayı, onaylanan tasarımın ekran görüntüleriyle piksel piksel karşılaştırır.
// Çalıştır: node scripts/derle.ts && node test/e2e/karsilastir.ts   → test/e2e/cikti/fark-<ad>.png
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { ac, boyut, cikti, dugme, kok } from './yardim.ts';

const EKRANLAR = path.join(kok, '../Docs/Tasarim/Ekranlar');
const yol: Record<string, (p: Page) => Promise<unknown>> = {
  plan: async () => {},
  bekleyenler: (p) => p.getByRole('button', { name: /^Bekleyenler/ }).click(),
  odak: (p) => dugme(p, 'Odaklan, 40 A koruma testini yap').first().click(),
  projeler: (p) => dugme(p, 'Projeler').click(),
  'motor-ecu': async (p) => { await dugme(p, 'Projeler').click(); await p.locator('.phead', { hasText: 'Motor ECU' }).click(); },
  takvim: (p) => dugme(p, 'Takvim').first().click(),
  'hizli-ekle': async (p) => { await dugme(p, 'Hızlı ekle').click(); await p.locator('.dock select').first().selectOption({ label: 'Motor ECU' }); },
  dar: async () => {},
};

for (const [ad, git] of Object.entries(yol)) {
  // Taslağın bir piksellik dış çerçevesi pencerede yoktur, karşılaştırma onun içinden başlar.
  const tasarim = fs.readFileSync(path.join(EKRANLAR, `${ad}.png`)), en = tasarim.readUInt32BE(16) - 2, boy = tasarim.readUInt32BE(20) - 2;
  const u = await ac({ en, boy: Math.min(boy, 1000) });
  await boyut(u.app, en, boy);
  await git(u.p);
  await u.p.addStyleTag({ content: '.iz .demobar,.iz .toast{display:none!important} .iz ::-webkit-scrollbar{width:0!important}' }).catch(() => {});
  await u.p.evaluate(() => { for (const x of document.querySelectorAll<HTMLElement>('.demobar,.toast')) x.style.display = 'none'; });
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
  console.log(ad.padEnd(12), `${en}×${boy}`, `%${oran}`, satirlar);
  await u.kapat();
}
