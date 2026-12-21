// Uygulamanın stilini, onaylanan tasarımın okunabilir kaynağından üretir.
// Tasarım değişirse: npm run tasarim. Sapma olursa test/ui/tasarim.test.ts uyarır.
import fs from 'node:fs';
import path from 'node:path';

export const KAYNAK = path.resolve(import.meta.dirname, '../../Docs/Tasarim/Kaynak/asistan.html');
export const HEDEF = path.resolve(import.meta.dirname, '../src/ui/design/tasarim.css');

export function tasarimCss(html: string) {
  const css = /<style>\r?\n?([\s\S]*?)<\/style>/.exec(html);
  if (!css) throw Error('Tasarım kaynağında <style> bulunamadı.');
  const govde = css[1]!.replaceAll('\r', '').replaceAll('#asistan-weekly .iz', '.iz').trimEnd();
  return `/* Docs/Tasarim/Kaynak/asistan.html dosyasından üretildi. Elle düzenleme, "npm run tasarim" çalıştır. */\n${govde}\n`;
}

if (import.meta.main) {
  fs.writeFileSync(HEDEF, tasarimCss(fs.readFileSync(KAYNAK, 'utf8')));
  console.log('Yazıldı:', path.relative(process.cwd(), HEDEF));
}
