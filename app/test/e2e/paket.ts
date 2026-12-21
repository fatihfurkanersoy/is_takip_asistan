// Bütün uçtan uca denemeleri paketlenmiş programla yapar. Önce: node scripts/paketle.ts --deneme
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { kok } from './yardim.ts';

const klasor = path.join(kok, 'dist/deneme');
const yollar = ['win-unpacked/Asistan.exe', 'linux-unpacked/asistan', 'mac/Asistan.app/Contents/MacOS/Asistan', 'mac-arm64/Asistan.app/Contents/MacOS/Asistan'];
const program = yollar.map((yol) => path.join(klasor, yol)).find((yol) => fs.existsSync(yol));
if (!program) throw Error('Paketlenmiş program bulunamadı.');
const { status } = spawnSync(process.execPath, ['--test', '--test-concurrency=1', 'test/e2e/**/*.test.ts'], {
  cwd: kok, stdio: 'inherit', env: { ...process.env, ASISTAN_PROGRAM: program },
});
process.exit(status ?? 1);
