// Denemeler için küçük bir GitLab. Gerçek bir sunucuya hiç gidilmez.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export const ANAHTAR = 'glpat-deneme';
type Kayit = Record<string, unknown>;
export interface Sahte {
  url: string;
  /** Gelen her istek: yöntem ve adres. */
  istekler: { yontem: string; yol: string; anahtar: string | undefined }[];
  isler: Kayit[]; birlesenler: Kayit[]; olaylar: Kayit[]; projeler: Record<number, string>;
  /** “projects/ekip/isler” ya da “groups/ekip” → wiki sayfaları. */
  wikiler: Record<string, Kayit[]>;
  /** Doluysa istek önce buraya sorulur. True dönerse yanıtı o vermiştir. */
  araya: ((yol: string, yanit: http.ServerResponse) => boolean) | null;
  kapat(): Promise<void>;
}

export async function sahteGitLab(): Promise<Sahte> {
  const s: Sahte = {
    url: '', istekler: [], isler: [], birlesenler: [], olaylar: [], projeler: { 7: 'ekip/isler', 8: 'gomulu/ecu' }, wikiler: {}, araya: null,
    kapat: () => new Promise((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()); }),
  };
  const sunucu = http.createServer((istek, yanit) => {
    const u = new URL(istek.url!, 'http://x'), anahtar = istek.headers['private-token'] as string | undefined;
    s.istekler.push({ yontem: istek.method!, yol: istek.url!, anahtar });
    if (s.araya?.(istek.url!, yanit)) return;
    const gonder = (veri: unknown, kod = 200, baslik: http.OutgoingHttpHeaders = {}) => {
      yanit.writeHead(kod, { 'content-type': 'application/json', ...baslik });
      yanit.end(JSON.stringify(veri));
    };
    if (istek.method !== 'GET') return gonder({ message: 'yalnız okunur' }, 405);
    if (anahtar !== ANAHTAR) return gonder({ message: '401 Unauthorized' }, 401);
    const sayfala = (liste: Kayit[]) => {
      const boy = Number(u.searchParams.get('per_page') ?? 20), no = Number(u.searchParams.get('page') ?? 1);
      gonder(liste.slice((no - 1) * boy, no * boy), 200, { 'x-next-page': liste.length > no * boy ? String(no + 1) : '' });
    };
    const wiki = /^\/api\/v4\/((?:projects|groups)\/[^/]+)\/wikis$/.exec(u.pathname);
    if (wiki) {
      // Gerçek sunucu gibi: wiki listesi sayfalanmaz, içerik ancak istenirse gelir.
      const sayfalar = s.wikiler[decodeURIComponent(wiki[1]!)];
      return sayfalar ? gonder(sayfalar) : gonder({ message: '404 Not Found' }, 404);
    }
    const proje = /^\/api\/v4\/projects\/([^/]+)(\/issues)?$/.exec(u.pathname);
    if (proje) {
      const ad = decodeURIComponent(proje[1]!), giris = Object.entries(s.projeler).find(([id, yol]) => id === ad || yol === ad);
      if (!giris) return gonder({ message: '404 Project Not Found' }, 404);
      if (!proje[2]) return gonder({ id: Number(giris[0]), name: giris[1].split('/').at(-1), path_with_namespace: giris[1], web_url: `${s.url}/${giris[1]}` });
      const iidler = u.searchParams.getAll('iids[]').map(Number), durum = u.searchParams.get('state');
      return sayfala(s.isler.filter((i) => !i || i.project_id === Number(giris[0]) && (!iidler.length || iidler.includes(i.iid as number)) && (!durum || i.state === durum)));
    }
    if (u.pathname === '/api/v4/merge_requests') return sayfala(s.birlesenler);
    if (u.pathname === '/api/v4/events') return sayfala(s.olaylar);
    gonder({ message: '404 Not Found' }, 404);
  });
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`;
  return s;
}

/** GitLab’ın döndürdüğü biçimde bir iş. */
export const sahteIs = (s: Sahte, iid: number, title: string, ek: Kayit = {}): Kayit => ({
  id: 1000 + iid, iid, project_id: 7, title, description: null, state: 'opened', labels: [], milestone: null, due_date: null, closed_at: null,
  created_at: '2026-12-10T09:00:00.000Z', updated_at: '2026-12-20T09:00:00.000Z',
  web_url: `${s.url}/ekip/isler/-/issues/${iid}`, references: { short: `#${iid}`, relative: `#${iid}`, full: `ekip/isler#${iid}` },
  time_stats: { time_estimate: 0, total_time_spent: 0, human_time_estimate: null, human_total_time_spent: null }, ...ek,
});
