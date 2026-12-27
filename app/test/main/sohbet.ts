// Chat denemelerinin ortak kurulumu: sahte sunucu, elle ilerleyen saat, bellekteki anahtar.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Post } from '../../src/core/chat/types.ts';
import { archiveFile, accountOf, archiveKey, ChatArchive } from '../../src/main/chat-archive.ts';
import { ChatSync, type Seen } from '../../src/main/chat-sync.ts';
import { RocketClient } from '../../src/main/rocket-client.ts';
import { denemeAgi } from '../ag.ts';
import { JETON, KULLANICI, sahteMesaj, type SahteRocket } from '../sahte-rocket.ts';
import { bellek } from './kasa.ts';
import { elSaati } from './saat.ts';

export const DK = 60_000, SA = 60 * DK, GUN = 24 * SA;
/** 5 Ocak 2027 Salı, 12.00 */
/** Program gibi bilgisayarın kendi saatiyle. GitHub’ın makinesi UTC’dedir, sabit saat dilimi orada düşürür. */
export const BASLANGIC = Date.parse('2027-01-05T12:00:00');
export const iso = (an: number) => new Date(an).toISOString();
export const klasorAc = () => fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-chat-'));

export async function esitleyen(r: SahteRocket, { klasor = klasorAc(), kasa = bellek(), an = BASLANGIC, bekleme = null as unknown } = {}) {
  const ag = denemeAgi(), saat = elSaati(an, ag.durul), dosya = archiveFile(klasor, accountOf(r.url, KULLANICI)), yeni = !fs.existsSync(dosya);
  r.saat = () => saat.simdi;
  const arsiv = ChatArchive.open(dosya, await archiveKey(kasa, yeni));
  if (yeni) arsiv.setMeta('start', { at: an, floor: an - 14 * GUN, url: r.url, user: KULLANICI, name: 'Deneme Kullanıcı', username: 'deneme' });
  const hafiza = { bekleme }, istemci = new RocketClient({ clock: saat, fetch: ag.fetch, load: () => hafiza.bekleme, save: (x) => (hafiza.bekleme = x) });
  const durum = { gorunen: 1 as Seen, hiz: 'standard' as 'standard' | 'slow' | 'paused', ozel: true, izlenen: new Set<string>(), red: 0 }, gelen: Post[] = [];
  const es = new ChatSync({
    client: istemci, clock: saat, archive: arsiv, access: async () => ({ url: r.url, user: KULLANICI, token: JETON }),
    pace: () => durum.hiz, dms: () => durum.ozel, seen: () => durum.gorunen, watched: () => durum.izlenen,
    onPosts: (_, yeniler) => void gelen.push(...yeniler), onRoom: () => {}, onView: () => {}, onRefused: () => durum.red++, log: (_, hata) => { throw hata; },
  });
  /** Uygulama gibi dakikada bir bakar. */
  const gecsin = async (ms: number) => { for (let kalan = ms; kalan > 0; kalan -= DK) { es.tick(); await saat.ilerle(Math.min(DK, kalan)); } };
  const metinler = async () => (await arsiv.posts()).map((x) => x.post.text);
  return { klasor, kasa, dosya, arsiv, es, saat, durum, gelen, istemci, hafiza, gecsin, metinler, durul: ag.durul };
}
/** Odaya sunucu saatiyle mesaj koyar. */
export function yaz(r: SahteRocket, oda: string, id: string, metin: string, an: number, ek: Record<string, unknown> = {}) {
  r.mesajlar[id] = sahteMesaj(id, metin, { rid: oda, ts: iso(an), _updatedAt: iso(an), ...ek });
}
