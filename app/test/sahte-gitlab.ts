// Denemeler için küçük bir GitLab. Gerçek bir sunucuya hiç gidilmez.
import { createHash } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tutuldu } from './ag.ts';
import { deniz, ornekIsler, ornekYorumlar, uyeler, type OrnekIs, type OrnekKisi, type OrnekYorum } from './ekip-ornek.ts';

export const ANAHTAR = 'glpat-deneme';
type Kayit = Record<string, unknown>;
/** Bir işe yazılmış süre. Saniyedir, düzeltmede eksidir. `kim` yazılmazsa Deniz’indir. */
export interface SahteSure {
  id: number; iid?: number; at: string; sn: number; kim?: string; ozet?: string;
  /** Birleştirme isteğine yazılmış. */
  mr?: number;
  /** Sayılır ama anahtar göremediği için listede çıkmaz. */
  gizli?: boolean;
  /** Yanıtın içinde satırı boş gelir. */
  bozuk?: boolean;
}
export interface Sahte {
  url: string;
  /** Gelen her istek: yöntem, adres ve varsa gövdesi. */
  istekler: { yontem: string; yol: string; anahtar: string | undefined; govde?: string }[];
  isler: Kayit[]; birlesenler: Kayit[]; olaylar: Kayit[]; projeler: Record<number, string>;
  /** “projects/ekip/isler” ya da “groups/ekip” → wiki sayfaları. */
  wikiler: Record<string, Kayit[]>;
  /** Anahtar → sahibi. Sahibi yazmıyorsa `/user` bilinmez, kişisel istek de atananlara göre süzülmez. */
  hesaplar: Record<string, OrnekKisi | null>;
  /** Projenin üyeleri. Null ise anahtar listeyi göremez. */
  uyeler: OrnekKisi[] | null;
  /** Projenin etiketleri: adı ve açık iş sayısı. Null ise anahtar listeyi göremez. */
  etiketler: { name: string; open_issues_count?: number }[] | null;
  /** Projenin iş şablonları: adı ve içeriği. Null ise anahtar göremez. */
  sablonlar: Record<string, string> | null;
  /** Şablonlar bu projenin deposunda mı? Gruptan geliyorsa dosyaları görünmez. */
  depo: boolean;
  /** `/version` yanıtı. Null ise söylenmez. */
  yayin: string | null;
  /** 7 numaralı projedeki süre kayıtları. Null ise sunucunun sürümü bunları vermez. */
  sureler: SahteSure[] | null;
  /** Sunucunun sürümü. 15.0 süreleri verir ama toplam sayılarını söylemez, süre yazma isteğini de tanımaz. */
  surum: '15.0' | '16.0';
  /** Anahtarın izinleri. Null ise sunucu söylemez. `api` yoksa süre yazılamaz. */
  izinler: string[] | null;
  /** Projede süre yazma yetkisi. */
  yetki: boolean;
  /** Projenin ve üst gruplarının milestone’ları. Null ise anahtar göremez. */
  taslar: { id: number; due_date: string | null; updated_at: string }[] | null;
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
  /** Süre yazılırken ne olsun? `kayip`: işlenir, yanıtı gelmez. `kopuk`: işlenmeden bağlantı kopar. `hata`: kabul edilmez. Sıradaki istek alır, boşsa olağan yürür. */
  yazmada: ('kayip' | 'kopuk' | 'hata' | 'tamam')[];
  kapat(): Promise<void>;
}

export async function sahteGitLab(): Promise<Sahte> {
  const s: Sahte = {
    url: '', istekler: [], isler: [], birlesenler: [], olaylar: [], projeler: { 7: 'ekip/isler', 8: 'gomulu/ecu' }, wikiler: {},
    hesaplar: { [ANAHTAR]: deniz }, uyeler: [], etiketler: [], sablonlar: {}, depo: true, yayin: '17.4.2-ee', sureler: [], surum: '16.0', izinler: ['api'], yetki: true, yazmada: [], taslar: [], yorumlar: {}, fotograflar: {}, enCok: 0, gecikme: 0, araya: null,
    kapat: () => new Promise((r) => { sunucu.closeAllConnections(); sunucu.close(() => r()); }),
  };
  let acik = 0;
  const sunucu = http.createServer((istek, yanit) => {
    const u = new URL(istek.url!, 'http://x'), anahtar = istek.headers['private-token'] as string | undefined;
    const kayit: Sahte['istekler'][number] = { yontem: istek.method!, yol: istek.url!, anahtar };
    s.istekler.push(kayit);
    s.enCok = Math.max(s.enCok, ++acik);
    yanit.on('close', () => acik--);
    const basla = () => (s.gecikme ? void setTimeout(() => yanitla(istek, yanit, u, anahtar, kayit.govde), s.gecikme) : yanitla(istek, yanit, u, anahtar, kayit.govde));
    if (istek.method === 'GET') return void basla();
    const parcalar: Buffer[] = [];
    istek.on('data', (p: Buffer) => parcalar.push(p)).on('end', () => { kayit.govde = Buffer.concat(parcalar).toString(); basla(); });
  });
  const yanitla = (istek: http.IncomingMessage, yanit: http.ServerResponse, u: URL, anahtar: string | undefined, govde?: string) => {
    if (s.araya?.(istek.url!, yanit)) return tutuldu(istek, yanit);
    const gonder = (veri: unknown, kod = 200, baslik: http.OutgoingHttpHeaders = {}) => {
      yanit.writeHead(kod, { 'content-type': 'application/json', ...baslik });
      yanit.end(JSON.stringify(veri));
    };
    if (istek.method === 'POST' && u.pathname === '/api/graphql' && anahtar && Object.hasOwn(s.hesaplar, anahtar)) {
      const olay = s.yazmada.shift();
      if (olay === 'kopuk') return void yanit.destroy();
      const sonuc = olay === 'hata' ? { data: { timelogCreate: { timelog: null, errors: ['Time spent can\'t be blank'] }, timelogDelete: { timelog: null, errors: ['Failed to remove timelog'] } } } : sureYaz(s, JSON.parse(govde ?? '{}').query ?? '', s.hesaplar[anahtar]?.username ?? 'deniz');
      return olay === 'kayip' ? void yanit.destroy() : gonder(sonuc);
    }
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
    if (u.pathname === '/api/graphql') return gonder(sureSorgusu(s, u.searchParams));
    if (u.pathname === '/api/v4/user' && ben) return gonder(ben);
    if (u.pathname === '/api/v4/personal_access_tokens/self') return s.izinler ? gonder({ id: 1, name: 'asistan', active: true, scopes: s.izinler }) : gonder({ message: '404 Not Found' }, 404);
    const tek = /^\/api\/v4\/projects\/([^/]+)\/issues\/(\d+)$/.exec(u.pathname);
    if (tek) {
      const no = Object.entries(s.projeler).find(([id, yol]) => id === decodeURIComponent(tek[1]!) || yol === decodeURIComponent(tek[1]!))?.[0], is = s.isler.find((i) => i?.project_id === Number(no) && i.iid === Number(tek[2]));
      return is ? gonder(is) : gonder({ message: '404 Issue Not Found' }, 404);
    }
    if (/^\/api\/v4\/(?:version|metadata)$/.test(u.pathname)) return s.yayin ? gonder({ version: s.yayin, revision: 'abc' }) : gonder({ message: '403 Forbidden' }, 403);
    // Dosyanın kimliği içeriğine bağlıdır.
    const agac = /^\/api\/v4\/projects\/[^/]+\/repository\/tree$/.test(u.pathname);
    if (agac) return s.sablonlar && s.depo ? sayfala(Object.entries(s.sablonlar).map(([name, ic]) => ({ name: `${name}.md`, type: 'blob', id: createHash('sha1').update(ic).digest('hex') }))) : gonder({ message: '404 Tree Not Found' }, 404);
    const sablon = /^\/api\/v4\/projects\/([^/]+)\/templates\/issues(?:\/([^/]+))?$/.exec(u.pathname);
    if (sablon) {
      if (!s.sablonlar) return gonder({ message: '403 Forbidden' }, 403);
      const adi = sablon[2] && decodeURIComponent(sablon[2]);
      if (!adi) return sayfala(Object.keys(s.sablonlar).map((name) => ({ key: name, name })));
      return adi in s.sablonlar ? gonder({ name: adi, content: s.sablonlar[adi] }) : gonder({ message: '404 Template Not Found' }, 404);
    }
    const proje = /^\/api\/v4\/projects\/([^/]+)(\/issues(?:\/(\d+)\/notes)?|\/members\/all|\/labels|\/milestones)?$/.exec(u.pathname);
    if (proje) {
      const ad = decodeURIComponent(proje[1]!), giris = Object.entries(s.projeler).find(([id, yol]) => id === ad || yol === ad);
      if (!giris) return gonder({ message: '404 Project Not Found' }, 404);
      if (!proje[2]) return gonder({ id: Number(giris[0]), name: giris[1].split('/').at(-1), path_with_namespace: giris[1], web_url: `${s.url}/${giris[1]}` });
      if (proje[2] === '/members/all') return s.uyeler ? sayfala(s.uyeler as unknown as Kayit[]) : gonder({ message: '403 Forbidden' }, 403);
      if (proje[2] === '/labels') return s.etiketler ? sayfala(s.etiketler.map((e, i) => ({ id: 500 + i, color: '#428BCA', ...e, ...(u.searchParams.get('with_counts') !== 'true' && { open_issues_count: undefined }) }))) : gonder({ message: '403 Forbidden' }, 403);
      if (proje[2] === '/milestones') return s.taslar ? sayfala(s.taslar.filter((t) => t.updated_at >= (u.searchParams.get('updated_after') ?? ''))) : gonder({ message: '403 Forbidden' }, 403);
      // Eski sunucu gibi: yorum süzgecini tanımaz, sistem notlarını da gönderir.
      if (proje[3]) return sayfala((s.yorumlar[Number(proje[3])] ?? []) as unknown as Kayit[]);
      const iidler = u.searchParams.getAll('iids[]').map(Number), durum = u.searchParams.get('state'), kisisel = u.searchParams.get('scope') === 'assigned_to_me' && ben;
      // Gerçek sunucu gibi: aranan sözcüklerin hepsi başlıkta ya da açıklamada geçer.
      const aranan = (u.searchParams.get('search') ?? '').toLocaleLowerCase('tr').split(/\s+/).filter(Boolean), metni = (i: Kayit) => `${i.title} ${i.description ?? ''}`.toLocaleLowerCase('tr');
      const degisen = Date.parse(u.searchParams.get('updated_after') ?? '');
      const etiketi = (u.searchParams.get('labels') ?? '').split(',').filter(Boolean), sira = u.searchParams.get('order_by') as 'updated_at' | 'created_at' | null;
      const uyan = s.isler.filter((i) => !i || i.project_id === Number(giris[0]) && (!iidler.length || iidler.includes(i.iid as number)) && (!durum || i.state === durum) && (!degisen || Date.parse(i.updated_at as string) >= degisen) && aranan.every((a) => metni(i).includes(a)) && etiketi.every((e) => (i.labels as string[]).includes(e))
        && (!kisisel || (i.assignees as OrnekKisi[]).some((p) => p.id === ben.id)));
      return sayfala(sira ? uyan.sort((a, b) => String(b?.[sira]).localeCompare(String(a?.[sira]))) : uyan);
    }
    if (u.pathname === '/api/v4/merge_requests') return sayfala(s.birlesenler);
    if (u.pathname === '/api/v4/events') return sayfala(s.olaylar);
    gonder({ message: '404 Not Found' }, 404);
  };
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`;
  return s;
}

const sureDugumu = (s: Sahte, t: SahteSure) => {
  const i = s.isler.find((x) => x?.project_id === 7 && x.iid === t.iid);
  return t.bozuk ? null : {
    id: `gid://gitlab/Timelog/${t.id}`, spentAt: t.at, timeSpent: t.sn, summary: t.ozet ?? null, user: { username: t.kim ?? 'deniz' }, mergeRequest: t.mr ? { iid: String(t.mr) } : null,
    issue: i ? { iid: String(i.iid), title: i.title, webUrl: i.web_url, labels: { nodes: (i.labels as string[]).map((title) => ({ title })) } } : null,
  };
};
const TIMELOG = ['id', 'spentAt', 'timeSpent', 'user', 'issue', 'mergeRequest', 'note', 'summary'], ALT = ['nodes', 'edges', 'pageInfo', 'hasNextPage', 'endCursor', 'username', 'iid', 'title', 'webUrl', 'labels'];
/** GitLab 15.0’ın süre sorgusu gibi: tanımadığı bir alan sorgunun tamamını geri çevirir, yanıtın kodu yine 200’dür. */
function sureSorgusu(s: Sahte, soru: URLSearchParams): Kayit {
  const metin = soru.get('query') ?? '', v = JSON.parse(soru.get('variables') ?? '{}') as Record<string, string | null>, hata = (message: string) => ({ errors: [{ message, locations: [{ line: 1, column: 1 }] }] });
  if (!/^query\b/.test(metin)) return hata('Mutations are forbidden over GET');
  if (!s.sureler) return hata("Field 'timelogs' doesn't exist on type 'Query'");
  const govde = /timelogs\(([^)]*)\) \{(.*)\} \}$/s.exec(metin), bilinen = [...TIMELOG, ...ALT, ...(s.surum === '15.0' ? [] : ['count', 'totalSpentTime', 'project'])];
  if (!govde) return hata('Parse error on "}"');
  const yabanci = govde[2]!.replace(/\([^)]*\)/g, '').match(/\w+/g)!.find((x) => !bilinen.includes(x));
  if (yabanci) return hata(`Field '${yabanci}' doesn't exist on type '${yabanci === 'count' ? 'TimelogConnection' : 'Timelog'}'`);
  if (s.surum === '15.0' && /\bsort:/.test(govde[1]!)) return hata("Field 'timelogs' doesn't accept argument 'sort'");
  if (/startDate/.test(govde[1]!) && /startTime/.test(govde[1]!)) return { data: { timelogs: null }, errors: [{ message: 'Provide either a start date or time, but not both', path: ['timelogs'] }] };
  // Sunucunun günü UTC’dir. Süzgeç kişiye, projeye ve güne göredir.
  const uyan = v.project === 'gid://gitlab/Project/7' ? s.sureler.filter((t) => (t.kim ?? 'deniz') === v.user && Date.parse(t.at) >= Date.parse(`${v.from}T00:00:00Z`) && Date.parse(t.at) <= Date.parse(`${v.to}T23:59:59Z`)) : [];
  const bas = v.after ? Number(atob(v.after)) : 0, boy = Number(/first: (\d+)/.exec(govde[1]!)![1]), gorunen = uyan.filter((t) => !t.gizli), sayfa = gorunen.slice(bas, bas + boy);
  const nodes = sayfa.map((t) => sureDugumu(s, t)), son = bas + boy < gorunen.length;
  return { data: { timelogs: { count: uyan.length, pageInfo: { hasNextPage: son, endCursor: sayfa.length ? btoa(String(bas + boy)) : null }, nodes } } };
}

/** Süre ekleyen ve silen iki GraphQL isteği, 15.3 ve sonrasının denetimleriyle. Ekleyenin adı anahtarın sahibidir. */
function sureYaz(s: Sahte, metin: string, kim: string): Kayit {
  const [, ad, girdi] = /^mutation \{ (\w+)\(input: \{ (.*) \}\) \{ timelog/s.exec(metin) ?? [], hata = (message: string) => ({ errors: [{ message }] });
  const alan = (x: string) => { const m = new RegExp(`\\b${x}: ("(?:[^"\\\\]|\\\\.)*")`).exec(girdi ?? ''); return m ? (JSON.parse(m[1]!) as string) : null; };
  if (!ad || !['timelogCreate', 'timelogDelete'].includes(ad) || s.surum === '15.0' || !s.sureler) return hata(`Field '${ad}' doesn't exist on type 'Mutation'`);
  const yasak = hata("The resource that you are attempting to access does not exist or you don't have permission to perform this action");
  if (!s.yetki || !(s.izinler ?? ['api']).includes('api')) return yasak;
  if (ad === 'timelogDelete') {
    const no = Number(/\/Timelog\/(\d+)$/.exec(alan('id') ?? '')?.[1]), t = s.sureler.find((x) => x.id === no && (x.kim ?? 'deniz') === kim);
    if (!t) return yasak;
    s.sureler = s.sureler.filter((x) => x !== t);
    return { data: { timelogDelete: { timelog: { id: `gid://gitlab/Timelog/${no}` }, errors: [] } } };
  }
  const is = s.isler.find((i) => `gid://gitlab/Issue/${i.id}` === alan('issuableId')), sure = /^(?:(\d+)h)? ?(?:(\d+)m)?$/.exec(alan('timeSpent') ?? ''), at = alan('spentAt') ?? '', ozet = alan('summary');
  if (!is) return yasak;
  const sn = sure ? (Number(sure[1] ?? 0) * 60 + Number(sure[2] ?? 0)) * 60 : 0, geri = (e: string) => ({ data: { timelogCreate: { timelog: null, errors: [e] } } });
  if (!sn) return geri("Time spent can't be blank");
  if (Number.isNaN(Date.parse(at)) || ozet === null || ozet.length > 255) return geri('Summary is too long (maximum is 255 characters)');
  const t: SahteSure = { id: Math.max(9000, ...s.sureler.map((x) => x.id)) + 1, iid: is.iid as number, at: new Date(at).toISOString().replace('.000Z', 'Z'), sn, ozet, kim };
  s.sureler.push(t);
  return { data: { timelogCreate: { timelog: sureDugumu(s, t), errors: [] } } };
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
  Object.assign(s, { hesaplar: { [ANAHTAR]: deniz }, uyeler, yorumlar: isler ? {} : ornekYorumlar(), fotograflar: {}, etiketler: [], sablonlar: {}, depo: true, yayin: '17.4.2-ee', istekler: [], birlesenler: [], olaylar: [], sureler: [], surum: '16.0', izinler: ['api'], yetki: true, yazmada: [], taslar: [], araya: null, enCok: 0, gecikme: 0 });
  s.isler = (isler ?? ornekIsler()).map((i) => ekipIsi(s, i));
}
