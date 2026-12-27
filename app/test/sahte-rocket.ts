// Denemeler için küçük bir Rocket.Chat. Gerçek bir sunucuya hiç gidilmez.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export const KULLANICI = 'aobEdbYhXfu5hkeqG', JETON = 'gizli-jeton-1234567890';
/** Aynı sunucudaki ikinci hesap. */
export const BASKA = 'bQ7mWcYhXfu5hkZZ2', BASKA_JETON = 'gizli-jeton-9876543210';
type Kayit = Record<string, unknown>;
export interface SahteRocket {
  url: string;
  /** Gelen her istek: yöntem, adres ve kimlik başlıkları. */
  istekler: { yontem: string; yol: string; kullanici: string | undefined; jeton: string | undefined }[];
  /** Mesajın kimliği → sunucudaki hâli. */
  mesajlar: Record<string, Kayit>;
  /** Odanın kimliği → odanın ve üyeliğin sunucudaki hâli. */
  odalar: Record<string, SahteOda>;
  /** Silinen mesajlar, oda oda. */
  silinen: { _id: string; rid: string; _deletedAt: string }[];
  /** Dosya yolu → içeriği. */
  dosyalar: Record<string, { tur: string; veri: Buffer }>;
  /** Sunucunun saati. Verilmezse gerçek saat. */
  saat: (() => number) | null;
  /** Bu sürümde olmayan uçlar. */
  olmayan: Set<string>;
  /** Bir dakikada her uca tanınan istek. Sıfırsa sınır yok. */
  hiz: number;
  /** İzin verilmeyen istek geldiyse burada durur, her denemenin sonunda boş olmalıdır. */
  yasak: string[];
  /** Aynı anda açık kalan en çok istek. */
  esanli: number;
  /** Doluysa istek önce buraya sorulur. True dönerse yanıtı o vermiştir. */
  araya: ((yol: string, yanit: http.ServerResponse) => boolean) | null;
  /** Kanaldaki mesajın kopyalanan bağlantısı. */
  bag(id: string, oda?: string): string;
  sifirla(): void;
  kapat(): Promise<void>;
}

export interface SahteOda {
  /** Odayı gören hesap. Yazılmazsa `KULLANICI`. */
  kimin?: string;
  tur: 'c' | 'p' | 'd'; ad: string; kisiler?: string[]; uye?: boolean; erisim?: boolean; guncel?: number;
  /** Okunmamış sayaçları. Hiçbir istek bunları değiştirmemelidir. */
  okunmamis?: number; anilma?: number;
}
/** Asistan’ın çağırabildiği uçların tamamı. Başkası gelirse deneme düşer. */
const IZINLI = /^\/(?:api\/v1\/(?:me|subscriptions\.get|rooms\.get|channels\.history|groups\.history|im\.history|chat\.getMessage|chat\.syncMessages|chat\.getThreadMessages|chat\.search)|file-upload\/[^/]+\/[^/]+)$/;
const bastan = () => ({ istekler: [], mesajlar: {}, odalar: {}, silinen: [], dosyalar: {}, saat: null, olmayan: new Set<string>(), hiz: 0, yasak: [], esanli: 0, araya: null }) satisfies Partial<SahteRocket>;
const an = (x: unknown) => Date.parse(String(x));

export async function sahteRocket(): Promise<SahteRocket> {
  const s: SahteRocket = {
    url: '', ...bastan(),
    bag: (id, oda = 'channel/motor-ekibi') => `${s.url}/${oda}?msg=${id}`,
    sifirla: () => void Object.assign(s, bastan()),
    kapat: () => new Promise((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()); }),
  };
  let acik = 0;
  const sayac = new Map<string, number[]>();
  const sunucu = http.createServer((istek, yanit) => {
    s.esanli = Math.max(s.esanli, ++acik);
    yanit.once('close', () => acik--);
    if (s.saat) yanit.setHeader('date', new Date(s.saat()).toUTCString());
    const u = new URL(istek.url!, 'http://x'), kullanici = istek.headers['x-user-id'] as string | undefined, jeton = istek.headers['x-auth-token'] as string | undefined;
    s.istekler.push({ yontem: istek.method!, yol: istek.url!, kullanici, jeton });
    if (istek.method !== 'GET' || !IZINLI.test(u.pathname)) s.yasak.push(`${istek.method} ${istek.url}`);
    if (s.araya?.(istek.url!, yanit)) return;
    const gonder = (veri: unknown, kod = 200) => {
      yanit.writeHead(kod, { 'content-type': 'application/json' });
      yanit.end(JSON.stringify(veri));
    };
    if (istek.method !== 'GET') return gonder({ success: false, error: 'yalnız okunur' }, 405);
    if (!((kullanici === KULLANICI && jeton === JETON) || (kullanici === BASKA && jeton === BASKA_JETON))) return gonder({ status: 'error', message: 'You must be logged in to do this.' }, 401);
    if (u.pathname === '/api/v1/me') return gonder({ _id: kullanici, ...(kullanici === BASKA ? { name: 'Başka Kullanıcı', username: 'baska' } : { name: 'Deneme Kullanıcı', username: 'deneme' }), active: true, success: true });
    if (u.pathname === '/api/v1/chat.getMessage') {
      const mesaj = s.mesajlar[u.searchParams.get('msgId') ?? ''];
      return mesaj ? gonder({ message: mesaj, success: true }) : gonder({ success: false }, 400);
    }
    const uc = u.pathname.replace('/api/v1/', ''), p = u.searchParams, simdi = s.saat?.() ?? Date.now();
    if (s.hiz) {
      const son = (sayac.get(uc) ?? []).filter((x) => simdi - x < 60_000 && x <= simdi), bosalir = (son[0] ?? simdi) + 60_000;
      yanit.setHeader('x-ratelimit-limit', s.hiz);
      yanit.setHeader('x-ratelimit-remaining', Math.max(0, s.hiz - son.length - 1));
      yanit.setHeader('x-ratelimit-reset', bosalir);
      if (son.length >= s.hiz) return gonder({ success: false, error: 'error-too-many-requests' }, 429);
      sayac.set(uc, [...son, simdi]);
    }
    if (u.pathname.startsWith('/file-upload/')) {
      const dosya = s.dosyalar[u.pathname];
      if (!dosya) return gonder({ success: false }, 404);
      yanit.writeHead(200, { 'content-type': dosya.tur });
      return yanit.end(dosya.veri);
    }
    if (s.olmayan.has(uc)) return gonder({ success: false, error: 'API endpoint does not exist' }, 404);
    const odalar = Object.entries(s.odalar), uyesi = odalar.filter(([, o]) => o.uye !== false && (o.kimin ?? KULLANICI) === kullanici), icinde = (rid: string) => Object.values(s.mesajlar).filter((m) => m.rid === rid);
    const hareket = (rid: string, o: SahteOda) => Math.max(o.guncel ?? 0, ...icinde(rid).map((m) => an(m.ts))), taze = (x: number) => !p.has('updatedSince') || x > an(p.get('updatedSince'));
    if (uc === 'rooms.get') {
      return gonder({ success: true, remove: [], update: uyesi.filter(([id, o]) => taze(hareket(id, o))).map(([id, o]) => ({
        _id: id, t: o.tur, ...(o.tur === 'd' ? { uids: [kullanici, ...(o.kisiler ?? [])], usernames: ['deneme', o.ad] } : { name: o.ad }), lm: new Date(hareket(id, o)).toISOString(), _updatedAt: new Date(hareket(id, o)).toISOString(),
      })) });
    }
    if (uc === 'subscriptions.get') {
      return gonder({ success: true, remove: [], update: uyesi.map(([id, o]) => ({ _id: `uyelik-${id}`, rid: id, t: o.tur, name: o.ad, fname: o.ad, open: true, unread: o.okunmamis ?? 0, userMentions: o.anilma ?? 0, u: { _id: kullanici } })) });
    }
    const rid = p.get('roomId') ?? '', oda = s.odalar[rid], kapali = () => gonder({ success: false, error: 'unauthorized' }, 403);
    const UCLAR: Record<string, string> = { 'channels.history': 'c', 'groups.history': 'p', 'im.history': 'd' };
    if (UCLAR[uc]) {
      if (!oda || oda.tur !== UCLAR[uc]) return gonder({ success: false, errorType: 'error-room-not-found' }, 400);
      if (oda.erisim === false) return kapali();
      const ust = p.has('latest') ? an(p.get('latest')) : simdi, alt = p.has('oldest') ? an(p.get('oldest')) : 0, dahil = p.get('inclusive') === 'true', yorumlu = p.get('showThreadMessages') === 'true' || oda.tur === 'p';
      const uyan = icinde(rid).filter((m) => (dahil ? an(m.ts) >= alt && an(m.ts) <= ust : an(m.ts) > alt && an(m.ts) < ust) && (yorumlu || !m.tmid || m.tshow)).sort((a, b) => an(b.ts) - an(a.ts) || String(a._id).localeCompare(String(b._id)));
      const bas = Number(p.get('offset') ?? 0);
      return gonder({ messages: uyan.slice(bas, bas + Number(p.get('count') ?? 20)), success: true });
    }
    if (uc === 'chat.syncMessages') {
      if (!oda || oda.erisim === false) return kapali();
      const once = an(p.get('lastUpdate'));
      return gonder({ success: true, result: { updated: icinde(rid).filter((m) => an(m._updatedAt) > once), deleted: s.silinen.filter((x) => x.rid === rid && an(x._deletedAt) > once).map(({ _id, _deletedAt }) => ({ _id, _deletedAt })) } });
    }
    if (uc === 'chat.getThreadMessages') {
      const tmid = p.get('tmid'), hepsi = Object.values(s.mesajlar).filter((m) => m.tmid === tmid).sort((a, b) => an(a.ts) - an(b.ts)), bas = Number(p.get('offset') ?? 0);
      return gonder({ messages: hepsi.slice(bas, bas + Number(p.get('count') ?? 50)), offset: bas, total: hepsi.length, success: true });
    }
    if (uc === 'chat.search') {
      if (!oda || oda.erisim === false) return kapali();
      const aranan = (p.get('searchText') ?? '').toLocaleLowerCase('tr-TR'), bas = Number(p.get('offset') ?? 0);
      return gonder({ messages: icinde(rid).filter((m) => String(m.msg).toLocaleLowerCase('tr-TR').includes(aranan)).sort((a, b) => an(b.ts) - an(a.ts)).slice(bas, bas + Number(p.get('count') ?? 20)), success: true });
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
