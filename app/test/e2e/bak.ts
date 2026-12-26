// Elle bakmak için: uygulamayı açar, verilen adımları yapar, ekran görüntüsü alır.
// Örnek: node test/e2e/bak.ts plan 1024 784 "tık:Projeler"
// TEMA=light ve YAZI=dm-sans görünümü seçer. ORNEK=0 boş açar, ILK=1 ilk kurulumla açar, GUNLUK=1 çalışma günlüğünün on günlük örneğini yükler, SAAT açılış anıdır.
import path from 'node:path';
import { ac, cagir, cikti, gunlukAc } from './yardim.ts';

const [ad = 'bak', en = '1024', boy = '784', ...adimlar] = process.argv.slice(2);
const { SAAT, ORNEK, GUNLUK, ILK, TEMA, YAZI } = process.env;
const u = await (GUNLUK ? gunlukAc : ac)({ en: Number(en), boy: Number(boy), ...(SAAT && { saat: SAAT }), ornek: !GUNLUK && !ILK && ORNEK !== '0', ilk: !!ILK });
if (TEMA || YAZI) await cagir(u.p, 'settings', { ...(TEMA && { theme: TEMA }), ...(YAZI && { fontId: YAZI }) });
for (const adim of adimlar) {
  const [tur, ...r] = adim.split(':'), deger = r.join(':');
  if (tur === 'tık') await u.p.getByRole('button', { name: deger.replace(/^=/, ''), exact: deger[0] === '=' }).first().click();
  else if (tur === 'sağ') await u.p.getByRole('button', { name: deger }).first().click({ button: 'right' });
  else if (tur === 'yaz') await u.p.keyboard.type(deger);
  else if (tur === 'tuş') await u.p.keyboard.press(deger);
  else if (tur === 'bekle') await u.p.waitForTimeout(Number(deger));
  else if (tur === 'js') console.log(JSON.stringify(await u.p.evaluate(deger)));
  else throw Error('Bilinmeyen adım: ' + tur);
}
await u.p.waitForTimeout(350);
await u.p.screenshot({ path: path.join(cikti, ad + '.png') });
if (u.hatalar.length) console.log('HATALAR', u.hatalar);
await u.kapat();
