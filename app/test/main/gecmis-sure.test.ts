// Geçmiş süreler: GitLab’dan okuma, önizleme ile yazma arasındaki değişiklikler, hesap ve sürüm. Sunucu sahtedir.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Refusal } from '../../src/core/commands.ts';
import { timesTable, type TimesReading } from '../../src/core/timelogs.ts';
import { GitLabLink } from '../../src/main/gitlab-link.ts';
import { PastTimes } from '../../src/main/past-times.ts';
import { Records } from '../../src/main/records.ts';
import { ahmet, deniz } from '../ekip-ornek.ts';
import { ANAHTAR, sahteGitLab, sahteIs, type SahteSure } from '../sahte-gitlab.ts';
import { an } from '../core/yardim.ts';
import { bellek } from './kasa.ts';

const BUGUN = '2026-12-25', s = await sahteGitLab(), temizlik: (() => void)[] = [];
let no = 0;
const sure = (iid: number, gun: string, dk: number, ek: Partial<SahteSure> = {}): SahteSure => ({ id: ++no, iid, at: `${gun}T09:00:00Z`, sn: dk * 60, ...ek });
beforeEach(() => Object.assign(s, {
  hesaplar: { [ANAHTAR]: deniz, 'glpat-ahmet': ahmet, 'glpat-adsiz': null }, istekler: [], araya: null, sureler: [], surum: '16.0',
  isler: [
    // İşin toplamında başkalarının süresi de vardır.
    sahteIs(s, 31, 'Motor ECU — Termokapül okuma', { labels: ['S3::Motor ECU'], time_stats: { time_estimate: 0, total_time_spent: 144_000, human_time_estimate: null, human_total_time_spent: '1w' } }),
    sahteIs(s, 32, 'Şarj eğrisi raporu'),
  ],
}));
after(async () => {
  temizlik.forEach((is) => is());
  await s.kapat();
});
const itiraz = (parca: RegExp) => (e: unknown) => e instanceof Refusal && parca.test(e.message);
async function kur({ bagli = true, anahtar = ANAHTAR }: { bagli?: boolean; anahtar?: string } = {}) {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-sure-')), saat = { simdi: an(BUGUN, '18:00') }, records = new Records(klasor, () => saat.simdi);
  const git: GitLabLink = new GitLabLink({ records, vault: bellek(), now: () => saat.simdi, onAccount: () => sureler.reset() });
  const sureler: PastTimes = new PastTimes({ records, client: () => git.client(), now: () => saat.simdi });
  temizlik.push(() => { records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  if (bagli) await git.connect(`${s.url}/ekip/isler/-/issues`, anahtar);
  s.istekler.length = 0;
  return { klasor, saat, records, git, sureler };
}
const sorulan = () => s.istekler.filter((x) => x.yol.startsWith('/api/graphql'));
const secilen = (r: Records, okunan: TimesReading) => timesTable(r.own.state, okunan).rows.filter((x) => x.on).map(({ key, kind, minutes }) => ({ key, kind, minutes }));
const satirlar = (r: Records) => Object.values(r.own.state.workEntries).map((e) => [e.day, e.title, e.minutes]).sort();

test('kullanıcının süreleri bütün sayfalarıyla, yalnız GET ile okunur; anahtar adrese yazılmaz', async () => {
  s.sureler = [
    ...Array.from({ length: 230 }, (_, i) => sure(31, `2026-12-${String(1 + (i % 25)).padStart(2, '0')}`, 6)),
    sure(31, '2026-12-22', 480, { kim: 'ahmet' }), sure(31, '2026-08-01', 60), sure(32, '2026-12-22', 45, { ozet: 'İlk çizim' }),
  ];
  const { records, sureler } = await kur(), r = (await sureler.read(false))!;
  assert.deepEqual([r.user, r.project, r.from, r.to, r.days.length, r.hidden, r.unread], ['deniz', 'ekip/isler', '2026-10-25', BUGUN, 26, 0, 0]);
  assert.equal(r.days.reduce((n, t) => n + t.minutes, 0), 230 * 6 + 45, 'işin toplamı ve başkasının süresi karışmaz');
  assert.deepEqual([...new Set(s.istekler.map((x) => x.yontem))], ['GET']);
  assert.ok(s.istekler.every((x) => x.anahtar === ANAHTAR && !x.yol.includes(ANAHTAR)));
  // Üç sayfa ve bir toplam. Sorgu GitLab 15.0’da bulunmayan bir alan içermez, hepsi okuma sorusudur.
  assert.equal(sorulan().length, 4);
  for (const x of sorulan()) assert.match(new URL(x.yol, s.url).searchParams.get('query')!, /^query\(/);
  const ilk = JSON.parse(new URL(sorulan()[0]!.yol, s.url).searchParams.get('variables')!);
  assert.deepEqual(ilk, { user: 'deniz', project: 'gid://gitlab/Project/7', from: '2026-10-24', to: '2026-12-26', after: null });
  assert.deepEqual([satirlar(records), records.own.history().length], [[], 0], 'okumak günlüğe bir şey yazmaz');
});

test('seçilenler tek işlemde yazılır, geri alınır, ikinci okumada yinelenmez', async () => {
  s.sureler = [sure(31, '2026-12-22', 90), sure(32, '2026-12-23', 45, { ozet: 'İlk çizim' })];
  const { records, sureler } = await kur(), r = (await sureler.read(false))!, sonuc = sureler.take(secilen(records, r));
  assert.equal(sonuc.notice, '2 kayıt GitLab’dan günlüğe alındı.');
  const beklenen = [['2026-12-22', 'Motor ECU — Termokapül okuma', 90], ['2026-12-23', 'Şarj eğrisi raporu', 45]];
  assert.deepEqual(satirlar(records), beklenen);
  assert.equal(records.own.history().length, 1);
  records.own.undo();
  assert.deepEqual(satirlar(records), []);
  records.own.redo();
  const yine = (await sureler.read(true))!;
  assert.deepEqual([secilen(records, yine), timesTable(records.own.state, yine).same], [[], 2]);
  // Aynı seçim, ekran eskiyse de ikinci kez yazılmaz.
  assert.throws(() => sureler.take([{ key: '31/2026-12-22', kind: 'new', minutes: 90 }]), itiraz(/Günlük bu arada değişti/));
  assert.deepEqual(satirlar(records), beklenen);
});

test('alınanlar kapatıp açınca kaynağıyla durur', async () => {
  s.sureler = [sure(31, '2026-12-22', 90)];
  const { klasor, records, sureler } = await kur();
  sureler.take(secilen(records, (await sureler.read(false))!));
  const yeni = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-sure-')), yeniden = new Records(yeni, () => an(BUGUN, '18:00')), yedek = path.join(klasor, 'y.db');
  temizlik.push(() => { yeniden.close(); fs.rmSync(yeni, { recursive: true, force: true }); });
  records.own.backupTo(yedek);
  yeniden.restore(yedek);
  const [e] = Object.values(yeniden.own.state.workEntries);
  assert.deepEqual(e!.source, { site: s.url.slice(7), ids: [no], day: '2026-12-22', minutes: 90 });
});

test('sayfa az önce okunduysa sunucuya gidilmez, istenince ve beş dakika sonra gidilir', async () => {
  s.sureler = [sure(31, '2026-12-22', 90)];
  const { saat, sureler } = await kur(), r = await sureler.read(false), once = sorulan().length;
  assert.equal(await sureler.read(false), r);
  assert.equal(sorulan().length, once);
  await sureler.read(true);
  assert.equal(sorulan().length, once * 2);
  saat.simdi += 6 * 60_000;
  await sureler.read(false);
  assert.equal(sorulan().length, once * 3);
});

test('süreleri vermeyen sürümde null döner, adımı kurulum atlar', async () => {
  const { sureler } = await kur();
  s.sureler = null;
  assert.equal(await sureler.read(false), null);
  assert.throws(() => sureler.take([]), itiraz(/yeniden oku/));
  s.araya = (yol, yanit) => yol.startsWith('/api/graphql') && !!yanit.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"404 Not Found"}');
  assert.equal(await sureler.read(true), null, 'GraphQL’i hiç olmayan sunucu');
});

test('GitLab 15.0 toplamı söylemez, süreler yine okunur', async () => {
  s.surum = '15.0';
  s.sureler = [sure(31, '2026-12-22', 90)];
  const { sureler } = await kur(), r = (await sureler.read(false))!;
  assert.deepEqual([r.days.length, r.hidden], [1, null]);
});

test('kısmi erişim: görünmeyen ve boş gelen satırların sayısı söylenir', async () => {
  s.sureler = [sure(31, '2026-12-22', 90), sure(31, '2026-12-21', 60, { gizli: true }), sure(32, '2026-12-21', 60, { gizli: true }), sure(32, '2026-12-20', 60, { bozuk: true }), sure(5, '2026-12-20', 30, { mr: 5 }), sure(99, '2026-12-20', 30)];
  const { sureler } = await kur(), r = (await sureler.read(false))!;
  assert.deepEqual([r.days.length, r.hidden, r.unread, r.merges], [1, 2, 2, 1]);
});

test('yarım kalan sayfalama hata verir, eksik liste gösterilmez', async () => {
  s.sureler = Array.from({ length: 150 }, () => sure(31, '2026-12-22', 1));
  const { records, sureler } = await kur(), yanitla = (govde: unknown) => (yol: string, yanit: ServerResponse) => yol.startsWith('/api/graphql') && !!yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(govde));
  // Sunucu hep aynı sayfayı gönderiyor, sayfanın sonu yazmıyor, yanıtın biçimi bozuk.
  s.araya = yanitla({ data: { timelogs: { pageInfo: { hasNextPage: true, endCursor: 'MQ' }, nodes: [] } } });
  await assert.rejects(sureler.read(true), itiraz(/tamamını göndermedi/));
  s.araya = yanitla({ data: { timelogs: { pageInfo: { hasNextPage: true, endCursor: null }, nodes: [] } } });
  await assert.rejects(sureler.read(true), itiraz(/tamamını göndermedi/));
  s.araya = yanitla({ data: { timelogs: { nodes: [] } } });
  await assert.rejects(sureler.read(true), itiraz(/süre kayıtlarını vermedi/));
  // İkinci sayfada bağlantı düştü.
  let kacinci = 0;
  s.araya = (yol, yanit) => yol.startsWith('/api/graphql') && ++kacinci === 2 && !!yanit.writeHead(502).end();
  await assert.rejects(sureler.read(true), itiraz(/yanıt vermiyor/));
  s.araya = null;
  assert.throws(() => sureler.take([{ key: '31/2026-12-22', kind: 'new', minutes: 150 }]), itiraz(/yeniden oku/), 'yarım okumadan sonra eski liste de yazılmaz');
  assert.deepEqual(satirlar(records), []);
  assert.equal((await sureler.read(true))!.days[0]!.minutes, 150);
});

test('izin yoksa ya da sorgu geri çevrilirse nedeni söylenir', async () => {
  const { sureler } = await kur(), yanitla = (kod: number, govde: unknown) => (s.araya = (yol, yanit) => yol.startsWith('/api/graphql') && !!yanit.writeHead(kod, { 'content-type': 'application/json' }).end(JSON.stringify(govde)));
  yanitla(200, { data: { timelogs: null }, errors: [{ message: "The resource that you are attempting to access does not exist or you don't have permission to perform this action", path: ['timelogs'] }] });
  await assert.rejects(sureler.read(true), itiraz(/göremiyor olabilir/));
  yanitla(200, { errors: [{ message: 'Query has complexity of 999, which exceeds max complexity of 250' }] });
  await assert.rejects(sureler.read(true), itiraz(/süre kayıtlarını vermedi/));
  yanitla(403, { error: 'insufficient_scope' });
  await assert.rejects(sureler.read(true), itiraz(/okuma izni yok/));
  yanitla(401, { message: '401 Unauthorized' });
  await assert.rejects(sureler.read(true), itiraz(/geçersiz/));
  s.araya = (yol, yanit) => yol.startsWith('/api/graphql') && !!yanit.writeHead(200, { 'content-type': 'text/html' }).end('<html>Giriş</html>');
  await assert.rejects(sureler.read(true), itiraz(/GitLab bulunamadı/));
});

test('bağlı değilken, anahtarın sahibi bilinmezken ve örnek verilerde okunmaz', async () => {
  const bagsiz = await kur({ bagli: false });
  await assert.rejects(bagsiz.sureler.read(false), itiraz(/Önce GitLab’a bağlan/));
  const adsiz = await kur({ anahtar: 'glpat-adsiz' });
  await assert.rejects(adsiz.sureler.read(false), itiraz(/kime ait/));
  assert.equal(sorulan().length, 0);
  s.sureler = [sure(31, '2026-12-22', 90)];
  const { records, sureler } = await kur(), secim = secilen(records, (await sureler.read(false))!);
  records.setDemo(true);
  await assert.rejects(sureler.read(true), itiraz(/Örnek veriler/));
  assert.throws(() => sureler.take(secim), itiraz(/Örnek veriler/));
  records.setDemo(false);
  assert.deepEqual(satirlar(records), []);
});

test('hesap, proje ya da kayıtlar değişince önceki okuma yazılmaz', async () => {
  s.sureler = [sure(31, '2026-12-22', 90), sure(32, '2026-12-22', 30, { kim: 'ahmet' })];
  const { klasor, records, git, sureler } = await kur(), secim = secilen(records, (await sureler.read(false))!);
  await git.connect(`${s.url}/ekip/isler/-/issues`, 'glpat-ahmet');
  assert.throws(() => sureler.take(secim), itiraz(/^Bağlantı ya da kayıtlar bu arada değişti/));
  const onun = (await sureler.read(false))!;
  assert.deepEqual([onun.user, onun.days.map((t) => [t.key, t.minutes])], ['ahmet', [['32/2026-12-22', 30]]]);
  // Okuma sürerken bağlantı kesildi.
  const yolda = Promise.withResolvers<ServerResponse>();
  s.araya = (yol, yanit) => {
    if (yol.startsWith('/api/graphql')) yolda.resolve(yanit);
    return yol.startsWith('/api/graphql');
  };
  const sonuc = assert.rejects(sureler.read(true), itiraz(/^Bağlantı ya da kayıtlar bu arada değişti/)), yanit = await yolda.promise;
  await git.leave();
  s.araya = null;
  yanit.writeHead(200, { 'content-type': 'application/json' }).end('{"data":{"timelogs":{"pageInfo":{"hasNextPage":false,"endCursor":null},"nodes":[]}}}');
  await sonuc;
  await git.connect(`${s.url}/ekip/isler/-/issues`, ANAHTAR);
  const yeni = secilen(records, (await sureler.read(false))!), yedek = path.join(klasor, 'geri.db');
  records.own.backupTo(yedek);
  records.restore(yedek);
  assert.throws(() => sureler.take(yeni), itiraz(/yeniden oku/));
  assert.deepEqual(satirlar(records), []);
});
