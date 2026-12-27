// Erişim anahtarlarını işletim sisteminin kasasıyla şifreler. Kayıtlara, yedeklere ve arayüze hiç geçmezler.
import fs from 'node:fs/promises';
import path from 'node:path';
import { safeStorage } from 'electron';
import { system } from './env.ts';
import type { Vault } from './outside.ts';

const vault = (name: string): Vault => {
  const file = path.join(system, `${name}.anahtar`);
  return {
    async save(secret) {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) return false;
      await fs.writeFile(file, await safeStorage.encryptStringAsync(secret));
      return true;
    },
    /** Başka bilgisayara taşınan anahtar açılamaz, kullanıcıdan yeniden istenir. */
    async load() {
      const data = await fs.readFile(file).catch(() => null);
      return data && (await safeStorage.decryptStringAsync(data)).result;
    },
    async clear() {
      await fs.rm(file, { force: true });
    },
  };
};
export const gitlabVault = vault('gitlab'), rocketVault = vault('rocket-chat'), aiVault = vault('yapay-zeka');
/** Mesaj arşivini açan anahtar. Kaybolursa arşiv okunamaz, bu yüzden güncellemede de silinmez. */
export const chatVault = vault('sohbet-arsivi');
