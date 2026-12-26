// Güncelleme: kayıtlar, ayarlar ve erişim anahtarları durur, programın kendine yazdığı her şey sıfırdan başlar.
import fs from 'node:fs';
import path from 'node:path';

const STAMP = 'surum';
/**
 * Anahtarlar, onları açan şifre (Local State) ve programın ikinci kez açılmasını önleyen kilit.
 * İş yorumlarında yazan adlar da kalır: yeniden okumak, yorumu olan her iş için GitLab’a bir istek demektir. Biçimi değiştiyse team-link.ts onu yok sayar.
 */
const STAYS = /^(.+\.anahtar|Local State|lockfile|Singleton.+|ekip-yorumlari\.json)$/;

/** Klasörü en son başka bir sürüm kullandıysa doğrudur. Kurulum dosyası damgayı sildiği için aynı sürüm yeniden kurulunca da öyledir. */
export function isUpdate(system: string, version: string) {
  try {
    return fs.readFileSync(path.join(system, STAMP), 'utf8') !== version;
  } catch {
    return true;
  }
}
/** Önbelleği, pencerenin yerini ve hata günlüğünü siler. Chromium klasörünü açmadan önce çağrılır. */
export function sweep(system: string) {
  const names = fs.existsSync(system) ? fs.readdirSync(system).filter((name) => !STAYS.test(name)) : [];
  // 1.3.0 ve öncesi pencerenin yerini kayıtların yanında tutuyordu.
  for (const name of [...names, '../pencere.json']) {
    try {
      fs.rmSync(path.join(system, name), { recursive: true, force: true });
    } catch {
      // Virüs tarayıcının o an tuttuğu dosya kalır, güncelleme onu beklemez.
    }
  }
}
/** Kayıtlar da açıldıktan sonra çağrılır. Güncelleme yarıda kalırsa sonraki açılışta baştan yapılır. */
export function finish(system: string, version: string) {
  try {
    fs.writeFileSync(path.join(system, STAMP), version);
  } catch {
    // Damga yazılamazsa sonraki açılış da güncelleme sayılır, kayıtlara bir şey olmaz.
  }
}
