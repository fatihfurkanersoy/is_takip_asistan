// Denemeler için küçük bir GitLab. Gerçek bir sunucuya hiç gidilmez.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tutuldu } from './ag.ts';
import { deniz, ornekIsler, ornekYorumlar, uyeler, type OrnekIs, type OrnekKisi, type OrnekYorum } from './ekip-ornek.ts';

export const ANAHTAR = 'glpat-deneme';
type Kayit = Record<string, unknown>;
export interface Sahte {
  url: string;
  /** Gelen her istek: yöntem ve adres. */
  istekler: { yontem: string; yol: string; anahtar: string | undefined }[];
  isler: Kayit[]; birlesenler: Kayit[]; olaylar: Kayit[]; projeler: Record<number, string>;
  /** “projects/ekip/isler” ya da “groups/ekip” → wiki sayfaları. */
  wikiler: Record<string, Kayit[]>;
  /** Anahtar → sahibi. Sahibi yazmıyorsa `/user` bilinmez, kişisel istek de atananlara göre süzülmez. */
  hesaplar: Record<string, OrnekKisi | null>;
  /** Projenin üyeleri. Null ise anahtar listeyi göremez. */
  uyeler: OrnekKisi[] | null;
  /** Projenin etiketleri: adı ve açık iş sayısı. Null ise anahtar listeyi göremez. */
  etiketler: { name: string; open_issues_count?: number }[] | null;
  /** İşin numarası → yorumları ve sistem notları. */
  yorumlar: Record<number, OrnekYorum[]>;
  /** Fotoğrafın yolu → içeriği. */
  fotograflar: Record<string, { tur: string; veri: Buffer }>;
  /** Aynı anda açık kalan en çok istek. */
  enCok: number;
  /** Her yanıttan önce beklenen süre, milisaniye. */
  gecikme: number;
  /** Doluysa istek önce buraya sorulur. True dönerse yanıtı o vermiştir. */
  araya: ((yol: string, yanit: http.ServerResponse) => boolean) | null;
  kapat(): Promise<void>;
}

export async function sahteGitLab(): Promise<Sahte> {
  const s: Sahte = {
    url: '', istekler: [], isler: [], birlesenler: [], olaylar: [], projeler: { 7: 'ekip/isler', 8: 'gomulu/ecu' }, wikiler: {},
    hesaplar: { [ANAHTAR]: deniz }, uyeler: [], etiketler: [], yorumlar: {}, fotograflar: {}, enCok: 0, gecikme: 0, araya: null,
    kapat: () => new Promise((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()); }),
  };
  let acik = 0;
  const sunucu = http.createServer((istek, yanit) => {
    const u = new URL(istek.url!, 'http://x'), anahtar = istek.headers['private-token'] as string | undefined;
    s.istekler.push({ yontem: istek.method!, yol: istek.url!, anahtar });
    s.enCok = Math.max(s.enCok, ++acik);
    yanit.on('close', () => acik--);
    if (s.gecikme) setTimeout(() => yanitla(istek, yanit, u, anahtar), s.gecikme);
    else yanitla(istek, yanit, u, anahtar);
  });
  const yanitla = (istek: http.IncomingMessage, yanit: http.ServerResponse, u: URL, anahtar: string | undefined) => {
    if (s.araya?.(istek.url!, yanit)) return tutuldu(istek, yanit);
    const gonder = (veri: unknown, kod = 200, baslik: http.OutgoingHttpHeaders = {}) => {
      yanit.writeHead(kod, { 'content-type': 'application/json', ...baslik });
      yanit.end(JSON.stringify(veri));
    };
    if (istek.method !== 'GET') return gonder({ message: 'yalnız okunur' }, 405);
    const fotograf = s.fotograflar[u.pathname];
    if (fotograf) return void yanit.writeHead(200, { 'content-type': fotograf.tur }).end(fotograf.veri);
    if (!anahtar || !Object.hasOwn(s.hesaplar, anahtar)) return gonder({ message: '401 Unauthorized' }, 401);
    const ben = s.hesaplar[anahtar];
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
    if (u.pathname === '/api/v4/user' && ben) return gonder(ben);
    const proje = /^\/api\/v4\/projects\/([^/]+)(\/issues(?:\/(\d+)\/notes)?|\/members\/all|\/labels)?$/.exec(u.pathname);
    if (proje) {
      const ad = decodeURIComponent(proje[1]!), giris = Object.entries(s.projeler).find(([id, yol]) => id === ad || yol === ad);
      if (!giris) return gonder({ message: '404 Project Not Found' }, 404);
      if (!proje[2]) return gonder({ id: Number(giris[0]), name: giris[1].split('/').at(-1), path_with_namespace: giris[1], web_url: `${s.url}/${giris[1]}` });
      if (proje[2] === '/members/all') return s.uyeler ? sayfala(s.uyeler as unknown as Kayit[]) : gonder({ message: '403 Forbidden' }, 403);
      if (proje[2] === '/labels') return s.etiketler ? sayfala(s.etiketler.map((e, i) => ({ id: 500 + i, color: '#428BCA', ...e, ...(u.searchParams.get('with_counts') !== 'true' && { open_issues_count: undefined }) }))) : gonder({ message: '403 Forbidden' }, 403);
      // Eski sunucu gibi: yorum süzgecini tanımaz, sistem notlarını da gönderir.
      if (proje[3]) return sayfala((s.yorumlar[Number(proje[3])] ?? []) as unknown as Kayit[]);
      const iidler = u.searchParams.getAll('iids[]').map(Number), durum = u.searchParams.get('state'), kisisel = u.searchParams.get('scope') === 'assigned_to_me' && ben;
      // Gerçek sunucu gibi: aranan sözcüklerin hepsi başlıkta ya da açıklamada geçer.
      const aranan = (u.searchParams.get('search') ?? '').toLocaleLowerCase('tr').split(/\s+/).filter(Boolean), metni = (i: Kayit) => `${i.title} ${i.description ?? ''}`.toLocaleLowerCase('tr');
      const uyan = s.isler.filter((i) => !i || i.project_id === Number(giris[0]) && (!iidler.length || iidler.includes(i.iid as number)) && (!durum || i.state === durum) && aranan.every((a) => metni(i).includes(a))
        && (!kisisel || (i.assignees as OrnekKisi[]).some((p) => p.id === ben.id)));
      return sayfala(u.searchParams.get('order_by') === 'updated_at' ? uyan.sort((a, b) => String(b?.updated_at).localeCompare(String(a?.updated_at))) : uyan);
    }
    if (u.pathname === '/api/v4/merge_requests') return sayfala(s.birlesenler);
    if (u.pathname === '/api/v4/events') return sayfala(s.olaylar);
    gonder({ message: '404 Not Found' }, 404);
  };
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`;
  return s;
}

/** GitLab’ın döndürdüğü biçimde bir iş. Anahtarın sahibine atanmıştır. */
export const sahteIs = (s: Sahte, iid: number, title: string, ek: Kayit = {}): Kayit => ({
  id: 1000 + iid, iid, project_id: 7, title, description: null, state: 'opened', labels: [], milestone: null, due_date: null, closed_at: null, assignees: [deniz],
  created_at: '2026-12-10T09:00:00.000Z', updated_at: '2026-12-20T09:00:00.000Z',
  web_url: `${s.url}/ekip/isler/-/issues/${iid}`, references: { short: `#${iid}`, relative: `#${iid}`, full: `ekip/isler#${iid}` },
  time_stats: { time_estimate: 0, total_time_spent: 0, human_time_estimate: null, human_total_time_spent: null }, ...ek,
});

/** Deneme ekibinin işi, sunucunun adresi ve yorum sayısıyla. */
export const ekipIsi = (s: Sahte, i: OrnekIs): Kayit => ({
  id: 1000 + i.iid, ...i, web_url: `${s.url}/ekip/isler/-/issues/${i.iid}`, references: { full: `ekip/isler#${i.iid}` },
  user_notes_count: (s.yorumlar[i.iid] ?? []).filter((y) => !y.system).length,
});
/** Sunucuyu deneme ekibiyle ya da verilen işlerle doldurur: anahtar Deniz’indir. */
export function ekibiKur(s: Sahte, isler?: OrnekIs[]) {
  Object.assign(s, { hesaplar: { [ANAHTAR]: deniz }, uyeler, yorumlar: isler ? {} : ornekYorumlar(), fotograflar: {}, istekler: [], birlesenler: [], olaylar: [], araya: null, enCok: 0, gecikme: 0 });
  s.isler = (isler ?? ornekIsler()).map((i) => ekipIsi(s, i));
}
