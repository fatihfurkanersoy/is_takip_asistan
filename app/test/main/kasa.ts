// Windows kasasının yerini tutan bellek. Şifrelemeyi değil, ne zaman ne saklandığını denemek içindir.
import type { Vault } from '../../src/main/outside.ts';

export const bellek = (icerik: string | null = null): Vault & { icerik: string | null } => ({
  icerik,
  async save(x) { this.icerik = x; return true; },
  async load() { return this.icerik; },
  async clear() { this.icerik = null; },
});
