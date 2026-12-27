// Kurulum dosyasını ve taşınabilir sürümü üretir. Sonuç: dist/
//   npm run paket             bu bilgisayarın sistemi için dağıtılacak dosyalar
//   npm run paket -- --deneme yalnız klasör; otomatik denemeler bu sürüme bağlanabilir (npm run test:paket)
import fs from 'node:fs';
import path from 'node:path';
// Electron’un kendisi npm install ile değil, ilk kullanımda iner. Temiz bir kopyada da paketlemeden önce hazır olsun.
import 'electron';
import type { Configuration } from 'electron-builder';
import { derle, kok } from './derle.ts';

const deneme = process.argv.includes('--deneme');
const cikti = path.join(kok, deneme ? 'dist/deneme' : 'dist');
// İndirilen paketleme araçları projenin içinde kalsın.
process.env.ELECTRON_BUILDER_CACHE ??= path.join(kok, 'node_modules/.cache/electron-builder');

/** electron-builder verilen nesneyi değiştirir, bu yüzden her seferinde yenisi kurulur. */
const ayar = (windows: 'dir' | 'nsis' | 'zip'): Configuration => ({
  appId: 'app.asistan',
  productName: 'Asistan',
  copyright: 'Asistan',
  directories: { output: cikti, buildResources: 'assets' },
  files: ['out/**/*', 'assets/tepsi.*', 'assets/ornek-gosterge.jpg', 'package.json'],
  // Asistan’ın, arayüze derlenen Svelte’in ve programla gelen yazı tiplerinin lisansı. Electron kendininkini zaten getirir.
  extraFiles: [
    { from: '../LICENSE', to: 'LICENSE.txt' }, { from: 'node_modules/svelte/LICENSE.md', to: 'LICENSE.svelte.txt' },
    ...['dm-sans', 'inter', 'manrope', 'source-sans-3'].map((ad) => ({ from: `src/ui/fonts/${ad}-OFL.txt`, to: `LICENSE.${ad}.txt` })),
  ],
  electronDist: 'node_modules/electron/dist',
  electronLanguages: ['tr', 'en-US'],
  npmRebuild: false,
  publish: null,
  // Program dosyası yalnız Asistan’ı çalıştırabilir, başka amaçla kullanılamaz.
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: deneme,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
  },
  win: { icon: 'assets/simge.ico', target: windows },
  // Yönetici izni istemeden, yalnız bu kullanıcı için kurulur. Kaldırınca kayıtlar silinmez.
  nsis: {
    oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, runAfterFinish: true, differentialPackage: false,
    packElevateHelper: false, include: 'scripts/kurulum.nsh',
    installerIcon: 'assets/simge.ico', uninstallerIcon: 'assets/simge.ico', uninstallDisplayName: 'Asistan',
    installerLanguages: ['tr_TR'], language: '1055',
    artifactName: 'Asistan-Kurulum-${version}.${ext}',
  },
  mac: { icon: 'assets/simge.png', target: deneme ? 'dir' : 'dmg', category: 'public.app-category.productivity' },
  linux: { icon: 'assets/simge.png', target: deneme ? 'dir' : 'AppImage', category: 'Office', executableName: 'asistan' },
  artifactName: 'Asistan-Tasinabilir-${version}.${ext}',
  afterPack: ({ appOutDir }) => fs.rmSync(path.join(appOutDir, 'resources/default_app.asar'), { force: true }),
});

const { build } = await import('electron-builder');
await derle();
fs.rmSync(cikti, { recursive: true, force: true });
await build({ config: ayar(deneme ? 'dir' : 'nsis'), projectDir: kok });
if (process.platform === 'win32' && !deneme) await tasinabilir();
for (const ad of fs.readdirSync(cikti)) {
  const yol = path.join(cikti, ad), bilgi = fs.statSync(yol);
  if (/^builder-.*\.ya?ml$/.test(ad)) fs.rmSync(yol);
  else if (bilgi.isFile()) console.log(`${path.relative(kok, yol)}  ${(bilgi.size / 1024 ** 2).toFixed(0)} MB`);
}

/** Taşınabilir sürümde “veri” klasörü programın yanında hazır gelir, kayıtlar o klasörde kalır. */
async function tasinabilir() {
  const program = path.join(cikti, 'win-unpacked'), veri = path.join(program, 'veri');
  fs.mkdirSync(veri);
  fs.writeFileSync(path.join(veri, 'OKU.txt'), 'Asistan kayıtlarını bu klasörde tutar. Programı başka bilgisayara taşırken klasörün tamamını kopyala.\r\n');
  await build({ config: ayar('zip'), projectDir: kok, prepackaged: program });
  fs.rmSync(veri, { recursive: true });
}
