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

/** Gizlenen ana pencerenin ne kadar sonra bellekten bırakılacağı. Kısa aralarda pencere anında geri gelir. */
export const REST_AFTER = testing && env.ASISTAN_BIRAK ? Number(env.ASISTAN_BIRAK) : 5 * 60_000;

export const shift = testing && env.ASISTAN_SAAT ? Date.parse(env.ASISTAN_SAAT) - Date.now() : 0;
export const now = () => Date.now() + shift;
/** Sunucuya art arda giden istekler arasında durur. Denemeler gerçek saniyeleri beklemez. */
export const pause = (ms: number) => new Promise<void>((go) => void setTimeout(go, testing ? ms / 100 : ms));

function dataFolder() {
  if (testing && env.ASISTAN_KLASOR) return env.ASISTAN_KLASOR;
  // Taşınabilir kullanım: programın yanında “veri” klasörü varsa kayıtlar orada tutulur.
  // Kurulu programın klasörü her güncellemede tamamen silinir, orada kayıt tutulmaz.
  const home = path.dirname(app.getPath('exe')), beside = path.join(home, 'veri');
  if (app.isPackaged && fs.existsSync(beside) && !fs.existsSync(path.join(home, 'Uninstall Asistan.exe'))) return beside;
  return path.join(app.getPath('appData'), app.isPackaged ? 'Asistan' : 'Asistan-gelistirme');
}
export const folder = dataFolder();
/** Programın kendi klasörü. Her güncellemede boşaltılır (update.ts), kaybolmaması gereken bilgi buraya değil kayıtlara yazılır. */
export const system = path.join(folder, 'sistem');
export const asset = (name: string) => path.join(app.getAppPath(), 'assets', name);
