// Ortam: veri klasörü, deneme saati ve başlangıç seçenekleri.
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

const { env, argv } = process;
/** Otomatik denemeler: pencere ekranda görünmez, saat ve klasör dışarıdan verilir. */
export const testing = env.ASISTAN_TEST === '1';
/** Denemede kullanıcının tepsisine, kısayollarına ve bildirimlerine dokunulmaz. Elle denemek için açılabilir. */
export const quiet = testing && env.ASISTAN_MASAUSTU !== '1';
export const startWithDemo = argv.includes('--ornek');
export const HIDDEN = '--tepsi', QUICK = '--hizli';
export const startHidden = argv.includes(HIDDEN);
/** Geliştirme sunucusu. Paketlenmiş sürümde yok sayılır. */
export const devServer = app.isPackaged ? undefined : env.ASISTAN_ARAYUZ;

/** Denemede gerçek ekranın yerine geçen ölçü, “2560x1440”. Verilmezse yazı büyümez, görüntüler taslakla aynı ölçüde kalır. */
export const fakeScreen = testing ? (env.ASISTAN_EKRAN ?? '0x0').split('x').map(Number) : null;

export const shift = testing && env.ASISTAN_SAAT ? Date.parse(env.ASISTAN_SAAT) - Date.now() : 0;
export const now = () => Date.now() + shift;

function dataFolder() {
  if (testing && env.ASISTAN_KLASOR) return env.ASISTAN_KLASOR;
  // Taşınabilir kullanım: programın yanında “veri” klasörü varsa kayıtlar orada tutulur.
  const beside = path.join(path.dirname(app.getPath('exe')), 'veri');
  if (app.isPackaged && fs.existsSync(beside)) return beside;
  return path.join(app.getPath('appData'), app.isPackaged ? 'Asistan' : 'Asistan-gelistirme');
}
export const folder = dataFolder();
export const asset = (name: string) => path.join(app.getAppPath(), 'assets', name);
