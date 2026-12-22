// Denemeler için küçük bir Rocket.Chat. Gerçek bir sunucuya hiç gidilmez.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export const KULLANICI = 'aobEdbYhXfu5hkeqG', JETON = 'gizli-jeton-1234567890';
type Kayit = Record<string, unknown>;
export interface SahteRocket {
  url: string;
  /** Gelen her istek: yöntem, adres ve kimlik başlıkları. */
  istekler: { yontem: string; yol: string; kullanici: string | undefined; jeton: string | undefined }[];
  /** Mesajın kimliği → sunucudaki hâli. */
  mesajlar: Record<string, Kayit>;
  /** Doluysa istek önce buraya sorulur. True dönerse yanıtı o vermiştir. */
  araya: ((yol: string, yanit: http.ServerResponse) => boolean) | null;
  /** Kanaldaki mesajın kopyalanan bağlantısı. */
  bag(id: string, oda?: string): string;
  sifirla(): void;
  kapat(): Promise<void>;
}

const bastan = () => ({ istekler: [], mesajlar: {}, araya: null }) satisfies Partial<SahteRocket>;

export async function sahteRocket(): Promise<SahteRocket> {
  const s: SahteRocket = {
    url: '', ...bastan(),
    bag: (id, oda = 'channel/motor-ekibi') => `${s.url}/${oda}?msg=${id}`,
    sifirla: () => void Object.assign(s, bastan()),
    kapat: () => new Promise((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()); }),
  };
  const sunucu = http.createServer((istek, yanit) => {
    const u = new URL(istek.url!, 'http://x'), kullanici = istek.headers['x-user-id'] as string | undefined, jeton = istek.headers['x-auth-token'] as string | undefined;
    s.istekler.push({ yontem: istek.method!, yol: istek.url!, kullanici, jeton });
    if (s.araya?.(istek.url!, yanit)) return;
    const gonder = (veri: unknown, kod = 200) => {
      yanit.writeHead(kod, { 'content-type': 'application/json' });
      yanit.end(JSON.stringify(veri));
    };
    if (istek.method !== 'GET') return gonder({ success: false, error: 'yalnız okunur' }, 405);
    if (kullanici !== KULLANICI || jeton !== JETON) return gonder({ status: 'error', message: 'You must be logged in to do this.' }, 401);
    if (u.pathname === '/api/v1/me') return gonder({ _id: KULLANICI, name: 'Deneme Kullanıcı', username: 'deneme', active: true, success: true });
    if (u.pathname === '/api/v1/chat.getMessage') {
      const mesaj = s.mesajlar[u.searchParams.get('msgId') ?? ''];
      return mesaj ? gonder({ message: mesaj, success: true }) : gonder({ success: false }, 400);
    }
    // Gerçek sunucu bilmediği adreste arayüzün sayfasını döndürür.
    yanit.writeHead(200, { 'content-type': 'text/html' });
    yanit.end('<!DOCTYPE html><title>Rocket.Chat</title>');
  });
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`;
  return s;
}
/** Rocket.Chat’in döndürdüğü biçimde bir mesaj. */
export const sahteMesaj = (id: string, msg: string, ek: Kayit = {}): Kayit => ({
  _id: id, rid: 'oda1', msg, ts: '2026-12-18T09:15:00.000Z', u: { _id: 'k2', username: 'ahmet.y', name: 'Ahmet Yılmaz' }, _updatedAt: '2026-12-18T09:15:00.000Z',
  mentions: [], channels: [], ...ek,
});
