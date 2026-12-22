// Uygulama ve tepsi simgelerini marka işaretinden, Docs/Tasarim/Varliklar çizimlerini arayüzdekinden üretir: npm run simge
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import electronYolu from 'electron';
import { _electron } from 'playwright-core';
import { ACCENTS } from '../src/core/settings.ts';
import { art, LOGO } from '../src/ui/design/cizim.ts';
import { kok } from './derle.ts';

const CELIK = ACCENTS[0]!;
/** CSS’teki color-mix(in srgb, a %n, b) ile aynı sonuç. */
const karis = (a: string, b: string, n: number) =>
  '#' + [1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) * n + parseInt(b.slice(i, i + 2), 16) * (100 - n)) / 100).toString(16).padStart(2, '0')).join('');

/** Üst çubuktaki işaretin tonu (--strong). */
const logo = LOGO.replaceAll('currentColor', karis(CELIK, '#f3f7ff', 48)), isaret = logo.replace(/^<svg[^>]*>|<\/svg>$/g, '');
const cizim = art('islemci').replace(/color-mix\(in srgb,var\(--wash\) (\d+)%,light-dark\(#\w+,(#\w+)\)\)/g, (_, n: string, koyu: string) => karis(CELIK, koyu, Number(n)));
for (const [ad, svg] of [['asistan-isaret', logo], ['islemci', cizim]] as const) {
  if (/var\(|color-mix|currentColor/.test(svg)) throw Error(`${ad}.svg içinde çözülmemiş renk kaldı.`);
  fs.writeFileSync(path.join(kok, '../Docs/Tasarim/Varliklar', `${ad}.svg`), `${svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')}\n`);
}

/** Koyu, yuvarlatılmış kare üstünde işaret. Küçük boyda işaret kareyi daha çok doldurur. */
const svg = (boy: number) => {
  const en = boy <= 24 ? 0.86 : boy <= 48 ? 0.78 : 0.68, olcek = (100 * en) / 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${boy}" height="${boy}" viewBox="0 0 100 100"><defs><linearGradient id="z" x2="1" y2="1"><stop stop-color="#2f3d54"/><stop offset=".62" stop-color="#141a24"/></linearGradient></defs><rect x="1" y="1" width="98" height="98" rx="23" fill="url(#z)" stroke="#46597a" stroke-width="${boy <= 24 ? 0 : 1.6}"/><g transform="translate(${50 - 20 * olcek} ${50 - 14.5 * olcek}) scale(${olcek})">${isaret}</g></svg>`;
};

const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-simge-'));
fs.writeFileSync(path.join(gecici, 'index.cjs'), 'require("electron").app.on("window-all-closed", () => {});');
const app = await _electron.launch({ executablePath: electronYolu as unknown as string, args: [path.join(gecici, 'index.cjs')] });
const ciz = (boy: number) =>
  app.evaluate(async ({ BrowserWindow }, [kaynak, n]) => {
    const win = new BrowserWindow({ show: false });
    await win.loadURL('about:blank');
    const sonuc = await win.webContents.executeJavaScript(`new Promise((tamam) => {
      const img = new Image();
      img.onload = () => {
        const c = Object.assign(document.createElement('canvas'), { width: ${n}, height: ${n} }), x = c.getContext('2d');
        x.drawImage(img, 0, 0, ${n}, ${n});
        tamam({ png: c.toDataURL('image/png').split(',')[1], rgba: [...x.getImageData(0, 0, ${n}, ${n}).data] });
      };
      img.src = 'data:image/svg+xml,' + encodeURIComponent(${JSON.stringify(kaynak)});
    })`);
    win.destroy();
    return sonuc as { png: string; rgba: number[] };
  }, [svg(boy), boy] as [string, number]);

/** Küçük boylar her Windows aracının okuduğu eski biçimde, 256 piksel PNG olarak yazılır. */
function icoParcasi(boy: number, { png, rgba }: { png: string; rgba: number[] }) {
  if (boy >= 256) return Buffer.from(png, 'base64');
  const maske = Math.ceil(boy / 32) * 4 * boy, b = Buffer.alloc(40 + boy * boy * 4 + maske);
  b.writeUInt32LE(40, 0);
  b.writeInt32LE(boy, 4);
  b.writeInt32LE(boy * 2, 8);
  b.writeUInt16LE(1, 12);
  b.writeUInt16LE(32, 14);
  for (let y = 0; y < boy; y++) {
    for (let x = 0; x < boy; x++) {
      const from = (y * boy + x) * 4, to = 40 + ((boy - 1 - y) * boy + x) * 4;
      b.set([rgba[from + 2]!, rgba[from + 1]!, rgba[from]!, rgba[from + 3]!], to);
    }
  }
  return b;
}
async function ico(dosya: string, boylar: number[]) {
  const parcalar = [];
  for (const boy of boylar) parcalar.push({ boy, veri: icoParcasi(boy, await ciz(boy)) });
  const bas = Buffer.alloc(6 + 16 * parcalar.length);
  bas.writeUInt16LE(1, 2);
  bas.writeUInt16LE(parcalar.length, 4);
  let yer = bas.length;
  parcalar.forEach(({ boy, veri }, i) => {
    const o = 6 + 16 * i;
    bas.set([boy % 256, boy % 256, 0, 0, 1, 0, 32, 0], o);
    bas.writeUInt32LE(veri.length, o + 8);
    bas.writeUInt32LE(yer, o + 12);
    yer += veri.length;
  });
  fs.writeFileSync(path.join(kok, 'assets', dosya), Buffer.concat([bas, ...parcalar.map((p) => p.veri)]));
}

await ico('simge.ico', [16, 20, 24, 32, 40, 48, 64, 128, 256]);
await ico('tepsi.ico', [16, 20, 24, 32]);
fs.writeFileSync(path.join(kok, 'assets/simge.png'), Buffer.from((await ciz(512)).png, 'base64'));
fs.writeFileSync(path.join(kok, 'assets/tepsi.png'), Buffer.from((await ciz(32)).png, 'base64'));
await app.close();
fs.rmSync(gecici, { recursive: true, force: true });
console.log('Simgeler yazıldı.');
