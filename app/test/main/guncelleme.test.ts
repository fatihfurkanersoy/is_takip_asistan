import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { finish, isUpdate, sweep } from '../../src/main/update.ts';

const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-guncelleme-'));
after(() => fs.rmSync(kok, { recursive: true, force: true }));

const KALAN = ['asistan.db', 'asistan.db-wal', 'chat/0a1b.db', 'sistem/Local State', 'sistem/gitlab.anahtar', 'sistem/lockfile', 'sistem/sohbet-arsivi.anahtar', 'sistem/yapay-zeka.anahtar', 'yedekler/asistan-2026-12-22.db'];
const GIDEN = ['pencere.json', 'sistem/Cache/Cache_Data/index', 'sistem/Local Storage/leveldb/CURRENT', 'sistem/Preferences', 'sistem/hata.log', 'sistem/pencere.json'];
/** Eski bir sürümün bıraktığı veri klasörü. */
function eski(ad: string) {
  const klasor = path.join(kok, ad), sistem = path.join(klasor, 'sistem');
  for (const yol of [...KALAN, ...GIDEN]) {
    fs.mkdirSync(path.dirname(path.join(klasor, yol)), { recursive: true });
    fs.writeFileSync(path.join(klasor, yol), yol);
  }
  const dosyalar = () => (fs.readdirSync(klasor, { recursive: true }) as string[])
    .filter((yol) => fs.statSync(path.join(klasor, yol)).isFile()).map((yol) => yol.replaceAll('\\', '/')).sort();
  return { klasor, sistem, dosyalar };
}

test('güncellemede kayıtlar, yedekler ve anahtarlar durur, eski sürümden başka bir şey kalmaz', () => {
  const { klasor, sistem, dosyalar } = eski('kalanlar');
  sweep(sistem);
  assert.deepEqual(dosyalar(), KALAN);
  for (const yol of KALAN) assert.equal(fs.readFileSync(path.join(klasor, yol), 'utf8'), yol, 'içi de değişmez');
  assert.deepEqual(fs.readdirSync(sistem).sort(), ['Local State', 'gitlab.anahtar', 'lockfile', 'sohbet-arsivi.anahtar', 'yapay-zeka.anahtar'], 'boş klasör de kalmaz');
});

test('yalnız başka sürümün ve yeniden kurulan programın ilk açılışı güncelleme sayılır', () => {
  const { sistem } = eski('damga'), damga = path.join(sistem, 'surum');
  assert.equal(isUpdate(sistem, '1.4.0'), true, '1.3.0 ve öncesi damga bırakmıyordu');
  assert.equal(isUpdate(sistem, '1.4.0'), true, 'yarıda kalan güncelleme baştan yapılır');
  finish(sistem, '1.4.0');
  assert.equal(isUpdate(sistem, '1.4.0'), false);
  assert.equal(isUpdate(sistem, '1.5.0'), true);
  assert.equal(isUpdate(sistem, '1.3.0'), true, 'eski sürüme dönüş de sıfırdan başlar');
  // Kurulum dosyası damgayı siler.
  fs.rmSync(damga);
  assert.equal(isUpdate(sistem, '1.4.0'), true);
});

test('ilk kurulumda silinecek bir şey yoktur', () => {
  const sistem = path.join(kok, 'ilk', 'sistem');
  sweep(sistem);
  assert.ok(!fs.existsSync(sistem));
  // Damga yazılamasa da program açılır.
  finish(sistem, '1.4.0');
  assert.equal(isUpdate(sistem, '1.4.0'), true);
});
