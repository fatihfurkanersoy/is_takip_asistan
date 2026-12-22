// Onaylanan tasarımın okunabilir kaynağından uygulamanın stilini ve çift tıkla açılan bağımsız taslağı üretir.
// Tasarım değişirse: npm run tasarim. Sapma olursa test/ui/tasarim.test.ts uyarır.
import fs from 'node:fs';
import path from 'node:path';

const TASARIM = path.resolve(import.meta.dirname, '../../Docs/Tasarim');
export const KAYNAK = path.join(TASARIM, 'Kaynak/asistan.html');
export const KOPYA = path.join(TASARIM, 'Asistan.html');
export const HEDEF = path.resolve(import.meta.dirname, '../src/ui/design/tasarim.css');

export function tasarimCss(html: string) {
  const css = /<style>\r?\n?([\s\S]*?)<\/style>/.exec(html);
  if (!css) throw Error('Tasarım kaynağında <style> bulunamadı.');
  const govde = css[1]!.replaceAll('\r', '').replaceAll('#asistan-weekly .iz', '.iz').trimEnd();
  return `/* Docs/Tasarim/Kaynak/asistan.html dosyasından üretildi. Elle düzenleme, "npm run tasarim" çalıştır. */\n${govde}\n`;
}

/** Tarayıcıda tek başına açılan taslak. İçerik politikası ağa çıkmasını engeller. */
export const taslakHtml = (html: string) => `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>Asistan – Haftalık plan</title>
<!-- Kaynak/asistan.html dosyasından üretildi. Elle düzenleme, app klasöründe "npm run tasarim" çalıştır. -->
<style>:root{color-scheme:dark;background:#0a0d12}body{max-width:1200px;margin:0 auto;padding:clamp(0px,1.5vw,20px)}.cursor-interaction{cursor:pointer}</style>
</head>
<body>
${html.replaceAll('\r', '').trim()}
</body>
</html>
`;

if (import.meta.main) {
  const html = fs.readFileSync(KAYNAK, 'utf8');
  for (const [dosya, icerik] of [[HEDEF, tasarimCss(html)], [KOPYA, taslakHtml(html)]] as const) {
    fs.writeFileSync(dosya, icerik);
    console.log('Yazıldı:', path.relative(process.cwd(), dosya));
  }
}
