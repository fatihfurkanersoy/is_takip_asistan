// Kurulum dosyasını ve taşınabilir sürümü üretir. Sonuç: dist/
//   npm run paket             bu bilgisayarın sistemi için dağıtılacak dosyalar
//   npm run paket -- --deneme yalnız klasör; otomatik denemeler bu sürüme bağlanabilir (npm run test:paket)
import fs from 'node:fs';
import path from 'node:path';
import type { Configuration } from 'electron-builder';
import { derle, kok } from './derle.ts';

const deneme = process.argv.includes('--deneme');
const cikti = path.join(kok, deneme ? 'dist/deneme' : 'dist');
// İndirilen paketleme araçları projenin içinde kalsın.
process.env.ELECTRON_BUILDER_CACHE ??= path.join(kok, 'node_modules/.cache/electron-builder');

const ayar: Configuration = {
  appId: 'app.asistan',
  productName: 'Asistan',
  copyright: 'Asistan',
  directories: { output: cikti, buildResources: 'assets' },
  files: ['out/**/*', 'assets/tepsi.*', 'package.json'],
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
  win: { icon: 'assets/simge.ico', target: deneme ? 'dir' : ['nsis', 'zip'] },
  // Yönetici izni istemeden, yalnız bu kullanıcı için kurulur. Kaldırınca kayıtlar silinmez.
  nsis: {
    oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, runAfterFinish: true,
    installerIcon: 'assets/simge.ico', uninstallerIcon: 'assets/simge.ico', uninstallDisplayName: 'Asistan',
    installerLanguages: ['tr_TR'], language: '1055',
    artifactName: 'Asistan-Kurulum-${version}.${ext}',
  },
  mac: { icon: 'assets/simge.png', target: deneme ? 'dir' : 'dmg', category: 'public.app-category.productivity' },
  linux: { icon: 'assets/simge.png', target: deneme ? 'dir' : 'AppImage', category: 'Office', executableName: 'asistan' },
  artifactName: 'Asistan-Tasinabilir-${version}.${ext}',
  afterPack: ({ appOutDir }) => fs.rmSync(path.join(appOutDir, 'resources/default_app.asar'), { force: true }),
};

const { build } = await import('electron-builder');
await derle();
fs.rmSync(cikti, { recursive: true, force: true });
await build({ config: ayar, projectDir: kok });
for (const ad of fs.readdirSync(cikti)) {
  const yol = path.join(cikti, ad), bilgi = fs.statSync(yol);
  if (bilgi.isFile() && /\.(exe|zip|dmg|AppImage)$/.test(ad)) console.log(`${path.relative(kok, yol)}  ${(bilgi.size / 1024 ** 2).toFixed(0)} MB`);
}
