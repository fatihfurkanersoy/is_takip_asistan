// GitLab anahtarını işletim sisteminin kasasıyla şifreler. Kayıtlara, yedeklere ve arayüze hiç geçmez.
import fs from 'node:fs/promises';
import path from 'node:path';
import { safeStorage } from 'electron';
import { folder } from './env.ts';
import type { Vault } from './gitlab-link.ts';

const FILE = path.join(folder, 'sistem', 'gitlab.anahtar');

export const vault: Vault = {
  async save(secret) {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return false;
    await fs.writeFile(FILE, await safeStorage.encryptStringAsync(secret));
    return true;
  },
  /** Başka bilgisayara taşınan anahtar açılamaz, kullanıcıdan yeniden istenir. */
  async load() {
    const data = await fs.readFile(FILE).catch(() => null);
    return data && (await safeStorage.decryptStringAsync(data)).result;
  },
  async clear() {
    await fs.rm(FILE, { force: true });
  },
};
