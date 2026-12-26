import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as bekle } from 'node:timers/promises';
import { knownIssues } from '../../src/core/gitlab.ts';
import { GitLabLink } from '../../src/main/gitlab-link.ts';
import { IssuePool } from '../../src/main/issue-pool.ts';
import { Records } from '../../src/main/records.ts';
import { TeamLink } from '../../src/main/team-link.ts';
import { denemeAgi } from '../ag.ts';
import { BUGUN, eda, ornekIs } from '../ekip-ornek.ts';
import { oneriIsleri } from '../oneri-ornek.ts';
import { ANAHTAR, ekibiKur, ekipIsi, sahteGitLab } from '../sahte-gitlab.ts';
import { an } from '../core/yardim.ts';
import { bellek } from './kasa.ts';
import { elSaati } from './saat.ts';

const s = await sahteGitLab(), temizlik: (() => void)[] = [], DK = 60_000;
beforeEach(() => ekibiKur(s, oneriIsleri()));
after(async () => {
  temizlik.forEach((is) => is());
  await s.kapat();
});

/** Uygulamadaki gibi: üç okuma aynı istemciyi paylaşır. */
async function kur({ bagli = true } = {}) {
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-havuz-')), { fetch, durul } = denemeAgi(), saat = elSaati(an(BUGUN, '09:50'), durul), { now } = saat, records = new Records(klasor, now), sorunlar: unknown[] = [];
  const git: GitLabLink = new GitLabLink({ records, vault: bellek(), now, fetch, onAccount: () => { ekip.reset(); havuz.reset(); } });
  const ekip: TeamLink = new TeamLink({
    place: () => records.settings.gitlab, client: () => git.client(), folder: path.join(klasor, 'sistem'), now, pause: async () => {}, load: () => records.own.getMeta('team'), save: (x) => records.own.setMeta('team', x),
  });
  const havuz: IssuePool = new IssuePool({ records, gitlab: git, team: ekip, clock: saat, log: (_, e) => sorunlar.push(e) });
  temizlik.push(() => { records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  if (bagli) await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  s.istekler = [];
  return { records, git, ekip, havuz, saat, durul, sorunlar, klasor };
}
const nolar = (h: IssuePool) => h.look().issues.filter((i) => !i.done).map((i) => i.iid).sort((a, b) => a - b);
const yeniIs = () => s.isler.push(ekipIsi(s, ornekIs(90, 'KTR | Yedek pil ölçer kartı', BUGUN, null, [eda], null, { updated_at: `${BUGUN}T06:50:00Z` })));
const kaynak = (ad: string) => fs.readFileSync(path.join(import.meta.dirname, '../../src', ad), 'utf8').replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');

test('bakmak istek göndermez; kişisel okuma ekip sekmesi açılmadan da kullanılır', async () => {
  const { havuz } = await kur();
  for (let i = 0; i < 50; i++) havuz.look();
  assert.deepEqual([nolar(havuz), havuz.look().at, havuz.look().known, s.istekler.length], [[12, 18], null, true, 0]);
  assert.equal(havuz.look(), havuz.look(), 'değişen bir şey yoksa yeniden kurulmaz');
});

test('proje bilgisi yoksa açık istek tek sayfa okur: 50 iş, bütün kapsam, son değişen önce', async () => {
  const { havuz, saat } = await kur();
  assert.equal(await havuz.fresh(), true);
  assert.equal(s.istekler.length, 1);
  const { pathname, searchParams: q } = new URL(s.istekler[0]!.yol, s.url);
  assert.equal(decodeURIComponent(pathname), '/api/v4/projects/ekip/isler/issues');
  assert.deepEqual([...q].sort(), [['order_by', 'updated_at'], ['page', '1'], ['per_page', '50'], ['scope', 'all'], ['sort', 'desc']]);
  assert.deepEqual([s.istekler[0]!.yontem, nolar(havuz)], ['GET', [12, 18, 25, 31, 33, 40]], 'kapalı #51 ve tamamlanmış #53 aday değildir');
  // On beş dakika boyunca güncel sayılır.
  saat.simdi += 14 * DK;
  assert.deepEqual([await havuz.fresh(), s.istekler.length], [true, 1]);
  saat.simdi += 2 * DK;
  assert.deepEqual([await havuz.fresh(), s.istekler.length], [true, 2]);
});

test('daha çok iş olsa da ikinci sayfa, ayrıntı, üye ya da yorum istenmez; önbellek güncel sayılmaz', async () => {
  const { havuz, ekip, klasor } = await kur();
  for (let i = 200; i < 280; i++) s.isler.push(ekipIsi(s, ornekIs(i, `İş ${i}`, '2026-12-01', null, [eda], null, { updated_at: `${BUGUN}T07:00:00Z` })));
  await havuz.fresh();
  assert.equal(s.istekler.length, 1);
  // Sayfada yer almayan kişisel işler silinmez.
  assert.deepEqual([nolar(havuz).length, nolar(havuz).includes(12), nolar(havuz).includes(31)], [52, true, false]);
  assert.deepEqual([ekip.peek().team, fs.existsSync(path.join(klasor, 'sistem/ekip.json'))], [null, false]);
});

test('ek okuma dakikada en çok bir kez başlar, çakışan istekler aynı sonucu bekler', async () => {
  const { havuz, saat } = await kur();
  await Promise.all([havuz.fresh(), havuz.fresh(), havuz.fresh()]);
  assert.equal(s.istekler.length, 1);
  // Hata, bekleme süresini kısaltmaz ve kendiliğinden yinelenmez.
  saat.simdi += 20 * DK;
  s.araya = (_, yanit) => { yanit.writeHead(500).end('{}'); return true; };
  assert.equal(await havuz.fresh(), false);
  for (let i = 0; i < 5; i++) await havuz.fresh();
  assert.equal(s.istekler.length, 2);
  await saat.ilerle(59_000);
  s.araya = null;
  assert.deepEqual([await havuz.fresh(), s.istekler.length, saat.bekleyen], [false, 2, 0]);
  await saat.ilerle(1000);
  assert.deepEqual([await havuz.fresh(), s.istekler.length], [true, 3]);
});

test('GitLab sekmesinin yeni okuması yeterlidir, sürüyorsa ona katılınır', async () => {
  const { havuz, ekip, saat } = await kur();
  s.gecikme = 15;
  void ekip.read();
  await bekle(3);
  assert.equal(await havuz.fresh(), true);
  assert.ok(!s.istekler.some((x) => x.yol.includes('order_by=updated_at')), 'ayrı okuma yapılmadı');
  await ekip.read();
  s.istekler = [];
  s.gecikme = 0;
  saat.simdi += 10 * DK;
  assert.deepEqual([await havuz.fresh(), s.istekler.length, nolar(havuz)], [true, 0, [12, 18, 25, 31, 33, 40]]);
});

test('yavaş sunucu en çok dört saniye bekletir, geç gelen sonuç yine işe yarar', async () => {
  const { havuz, saat, durul } = await kur();
  let birak = () => {};
  s.araya = (_, yanit) => { birak = () => { yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(s.isler)); }; return true; };
  const istek = havuz.fresh();
  await durul();
  await saat.ilerle(3999);
  assert.equal(await Promise.race([istek, bekle(10, 'bekliyor')]), 'bekliyor');
  await saat.ilerle(1);
  assert.equal(await istek, false);
  birak();
  await durul();
  assert.ok(nolar(havuz).includes(31));
});

test('sunucunun beklemesi ve sınırı aşan istek atlanmaz', async () => {
  const { havuz, saat } = await kur();
  s.araya = (_, yanit) => { yanit.writeHead(429, { 'retry-after': '300' }).end('{}'); return true; };
  assert.equal(await havuz.fresh(), false);
  s.araya = null;
  saat.simdi += 4 * DK;
  assert.deepEqual([await havuz.fresh(), s.istekler.length], [false, 1]);
  saat.simdi += DK;
  assert.deepEqual([await havuz.fresh(), s.istekler.length], [true, 2]);
});

test('bağlantı kapalıyken ve örnek verilerde istek yoktur', async () => {
  const { havuz, records } = await kur({ bagli: false });
  assert.deepEqual([await havuz.fresh(), havuz.look().scope], [false, 'yerel']);
  const bagli = await kur();
  bagli.records.setDemo(true);
  assert.deepEqual([await bagli.havuz.fresh(), bagli.havuz.look().scope, s.istekler.length], [false, 'yerel', 0]);
  assert.equal(records.settings.gitlab.on, false);
});

test('başka hesaba ya da projeye geçince eski okuma kullanılmaz, süren sonuç atılır', async () => {
  const { havuz, git, saat, durul } = await kur();
  await havuz.fresh();
  assert.ok(nolar(havuz).includes(31));
  s.hesaplar.baska = eda;
  await git.connect(`${s.url}/ekip/isler`, 'baska');
  assert.deepEqual([havuz.look().scope, nolar(havuz)], [`${s.url}/ekip/isler#104`, [33]], 'yalnız Eda’nın işi kaldı');
  // Okurken bağlantı kesilirse sonuç hiçbir yere geçmez.
  saat.simdi += 2 * DK;
  s.gecikme = 15;
  const suren = havuz.fresh();
  await bekle(5);
  await git.leave();
  assert.equal(await suren, false);
  await durul();
  assert.deepEqual([havuz.look().scope, havuz.look().issues], ['yerel', []]);
});

test('okurken hesap değişirse eski hesabın sonucu yenisine geçmez', async () => {
  const { havuz, git, durul } = await kur();
  let birak = () => {};
  s.araya = (yol, yanit) => {
    if (!yol.includes('per_page=50')) return false;
    birak = () => { yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(s.isler)); };
    return true;
  };
  const suren = havuz.fresh();
  await durul();
  s.hesaplar.baska = eda;
  await git.connect(`${s.url}/ekip/isler`, 'baska');
  birak();
  await suren;
  assert.deepEqual([havuz.look().scope, nolar(havuz)], [`${s.url}/ekip/isler#104`, [33]]);
});

// Arka planda açık liste ve son kapananlar

/** Açık listeyi ve son kapananları isteyen sorguların sayısı. */
const okunan = () => (['opened', 'closed'] as const).map((d) => s.istekler.filter((x) => new URL(x.yol, s.url).searchParams.get('state') === d).length);

/** Kayıtların tamamı: durum, sürüm ve geçmişin boyu. */
const kayitlar = ({ own }: Records) => structuredClone({ durum: own.state, rev: own.rev, gecmis: own.history().length });

test('GitLab sekmesi hiç açılmasa da ekip işi bulunur; Planım’a, kayıtlara ve ekibin önbelleğine bir şey yazılmaz', async () => {
  const { havuz, saat, durul, records, ekip, klasor } = await kur(), once = kayitlar(records);
  assert.deepEqual([nolar(havuz), havuz.look().read], [[12, 18], 'part']);
  havuz.tick();
  havuz.tick();
  await durul();
  assert.equal(s.istekler.length, 2);
  for (const [n, durum] of ['opened', 'closed'].entries()) {
    const q = new URL(s.istekler[n]!.yol, s.url).searchParams;
    assert.deepEqual([...q].sort(), [['order_by', 'updated_at'], ['page', '1'], ['per_page', '100'], ['scope', 'all'], ['sort', 'desc'], ['state', durum]]);
  }
  assert.deepEqual([nolar(havuz), havuz.look().read, [53, 51].map((n) => havuz.look().issues.find((i) => i.iid === n)!.done)], [[12, 18, 25, 31, 33, 40], 'project', ['finished', 'closed']]);
  assert.deepEqual([kayitlar(records), knownIssues(records.own.state).map((x) => x.link!.iid).sort()], [once, [12, 18, 53]]);
  assert.deepEqual([ekip.peek().team, fs.existsSync(path.join(klasor, 'sistem/ekip.json'))], [null, false]);
  // Pencere öndeyken on beş dakikada bir yenilenir, arkadayken sunucu boşuna yorulmaz.
  const dakikalar = async (n: number) => { for (let i = 0; i < n; i++) { await saat.ilerle(DK); havuz.tick(); await durul(); } return okunan(); };
  assert.deepEqual(await dakikalar(40), [1, 1], 'pencere önde değil');
  havuz.focus();
  assert.deepEqual([await dakikalar(1), await dakikalar(14), await dakikalar(1)], [[2, 2], [2, 2], [3, 3]]);
});

test('açık liste hep güncelken kapanan iş de bilinir; GitLab sekmesinin okuması son kapananların yerini tutmaz', async () => {
  const { havuz, ekip, saat, durul } = await kur(), durum = (iid: number) => havuz.look().issues.find((i) => i.iid === iid)?.done;
  havuz.focus();
  havuz.tick();
  await durul();
  assert.equal(durum(51), 'closed');
  // Eda’nın işi kapanıyor. Olağan kullanımda kullanıcı düğmeye bassa da bilgi güncel sayılır, ayrı bir okuma başlamaz.
  Object.assign(s.isler.find((i) => i.iid === 33)!, { state: 'closed', updated_at: `${BUGUN}T06:55:00Z` });
  for (let i = 0; i < 16; i++) { await saat.ilerle(DK); havuz.tick(); await durul(); await havuz.fresh(); }
  assert.deepEqual([durum(33), okunan(), s.istekler.length], ['closed', [2, 2], 4]);
  // Sekme açık listeyi yeni okuduysa yalnız kapananlar istenir.
  await ekip.read();
  s.istekler = [];
  for (let i = 0; i < 14; i++) { await saat.ilerle(DK); havuz.tick(); await durul(); }
  assert.deepEqual([okunan(), s.istekler.length], [[0, 1], 1]);
});

test('çok işli projede en çok beş sayfa okunur, yarım kalan liste görünmeyen işi kapanmış saymaz', async () => {
  const { havuz, durul } = await kur();
  for (let i = 0; i < 620; i++) s.isler.push(ekipIsi(s, ornekIs(200 + i, `İş ${i}`, '2026-12-01', null, [eda], null, { updated_at: `${BUGUN}T07:00:00Z` })));
  havuz.tick();
  await durul();
  assert.deepEqual([okunan(), havuz.look().read, nolar(havuz).length, nolar(havuz).includes(12)], [[5, 1], 'part', 502, true]);
});

test('sekmenin okuması yeterliyse açık liste istenmez; öneriler kapalıysa, bağlantı yoksa ve örnek verilerde arka planda okunmaz', async () => {
  const { havuz, ekip, durul, records, saat } = await kur(), istek = async () => { havuz.tick(); await durul(); return okunan(); };
  havuz.focus();
  await ekip.read();
  s.istekler = [];
  assert.deepEqual(await istek(), [0, 1]);
  await saat.ilerle(14 * DK);
  assert.deepEqual(await istek(), [0, 1]);
  records.saveSettings({ ai: { typing: false, fill: false } } as never);
  await saat.ilerle(2 * DK);
  assert.deepEqual(await istek(), [0, 1], 'yazarken öneri istenmiyor');
  records.saveSettings({ ai: { fill: true } } as never);
  assert.deepEqual(await istek(), [1, 2], 'iki öneriden biri yeter');
  records.setDemo(true);
  await saat.ilerle(20 * DK);
  assert.deepEqual(await istek(), [1, 2]);
  const bagsiz = await kur({ bagli: false });
  bagsiz.havuz.tick();
  await bagsiz.durul();
  assert.equal(s.istekler.length, 0);
});

test('pencere görünürken ekip okuması önce başlar, havuz aynı listeyi ikinci kez istemez', async () => {
  const { havuz, ekip, durul, saat } = await kur();
  havuz.focus();
  /** Uygulamadaki sıra (links.ts): önce ekip, sonra havuz. */
  const bak = async () => { s.istekler = []; await ekip.tick(); await ekip.peek().listing; havuz.tick(); await durul(); return ['state=opened', 'updated_after=', 'state=closed'].map((ne) => s.istekler.filter((x) => x.yol.includes('scope=all') && x.yol.includes(ne)).length); };
  assert.deepEqual(await bak(), [1, 0, 1]);
  for (let i = 0; i < 14; i++) { await saat.ilerle(DK); assert.deepEqual(await bak(), [0, 0, 0]); }
  await saat.ilerle(DK);
  assert.deepEqual([await bak(), s.istekler.length], [[0, 1, 0], 1], 'sonra yalnız değişenler istenir, son kapananlar da onunla gelir');
});

test('açık liste okunamazsa on beş dakikadan önce yinelenmez, bilinenler durur', async () => {
  const { havuz, saat, durul } = await kur();
  s.araya = (_, yanit) => { yanit.writeHead(500).end('{}'); return true; };
  havuz.focus();
  for (let i = 0; i < 15; i++) { havuz.tick(); await durul(); await saat.ilerle(DK); }
  assert.deepEqual([s.istekler.length, nolar(havuz)], [1, [12, 18]], 'liste gelmediyse sunucu kapananlar için ayrıca yorulmaz');
  s.araya = null;
  havuz.tick();
  await durul();
  assert.deepEqual([okunan(), nolar(havuz).includes(31)], [[2, 1], true]);
});

test('son kapananlar okunamazsa açık liste yine işe yarar ve yinelenmez', async () => {
  const { havuz, saat, durul } = await kur();
  s.araya = (yol, yanit) => { if (!yol.includes('state=closed')) return false; yanit.writeHead(500).end('{}'); return true; };
  havuz.focus();
  for (let i = 0; i < 14; i++) { havuz.tick(); await durul(); await saat.ilerle(DK); }
  assert.deepEqual([okunan(), nolar(havuz).includes(31), havuz.look().read], [[1, 1], true, 'project']);
});

// Özellikle istenen arama

test('özellikle istenen arama eski ve kapalı işi de getirir; bağlam, kayıt ve Planım değişmez', async () => {
  const { havuz, records } = await kur(), once = kayitlar(records), bul = (iid: number) => havuz.look().issues.find((i) => i.iid === iid);
  assert.equal(bul(51), undefined);
  assert.deepEqual(await havuz.search('KTR seri port sürücüsünü düzelttim'), { problem: null, iids: [51] });
  assert.deepEqual([s.istekler.length, bul(51)!.title, bul(51)!.done], [1, 'KTR | Seri port sürücüsü', 'closed']);
  const q = new URL(s.istekler[0]!.yol, s.url).searchParams;
  assert.deepEqual([q.get('search'), q.get('state'), q.get('per_page')], ['sürüc seri', null, '20'], 'kapalılar da aranır; genel sözcük ve ekler aramayı daraltmaz');
  // Numarayla da bulunur. Hiçbir arama tazelik iddia etmez, kişisel işler durur.
  assert.deepEqual([await havuz.search('#53'), bul(53)!.done, new URL(s.istekler.at(-1)!.yol, s.url).searchParams.get('iids[]')], [{ problem: null, iids: [53] }, 'finished', '53']);
  assert.deepEqual([havuz.look().at, havuz.look().read, nolar(havuz)], [null, 'part', [12, 18]]);
  assert.deepEqual([kayitlar(records), knownIssues(records.own.state).map((x) => x.link!.iid).sort()], [once, [12, 18, 53]]);
  assert.ok(s.istekler.every((x) => x.yontem === 'GET'));
});

test('aramada sözcükler birlikte geçmiyorsa yalnız en belirleyicisi aranır; en çok iki istek', async () => {
  const { havuz } = await kur(), aranan = () => s.istekler.map((x) => new URL(x.yol, s.url).searchParams.get('search'));
  assert.deepEqual((await havuz.search('kalibrasyon defteri')).iids, [31]);
  assert.deepEqual(aranan(), ['kalib defte', 'kalib']);
  s.istekler = [];
  assert.deepEqual([(await havuz.search('uydurma sözcük')).iids, aranan().length], [[], 2]);
  s.istekler = [];
  assert.deepEqual([await havuz.search('  '), aranan().length], [{ problem: 'Aramak için birkaç harf yaz.', iids: [] }, 0]);
});

test('aynı arama iki kez istenirse tek istek gider; hata, bekletme ve hesap değişimi söylenir', async () => {
  const { havuz, git, durul, saat } = await kur();
  const [bir, iki] = await Promise.all([havuz.search('basınç'), havuz.search('basınç')]);
  assert.deepEqual([bir.iids, iki.iids, s.istekler.length], [[31], [31], 1]);
  s.araya = (_, yanit) => { yanit.writeHead(429, { 'retry-after': '120' }).end('{}'); return true; };
  assert.ok((await havuz.search('kablo')).problem);
  s.araya = null;
  s.istekler = [];
  assert.deepEqual([(await havuz.search('kablo')).problem, s.istekler.length], ['GitLab bir süre bekletiyor.', 0]);
  await saat.ilerle(2 * DK);
  assert.deepEqual((await havuz.search('kablo')).iids, [18]);
  // Ararken hesap değişirse sonuç yenisine geçmez.
  let birak = () => {};
  s.araya = (yol, yanit) => {
    if (!yol.includes('search=')) return false;
    birak = () => { yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(s.isler)); };
    return true;
  };
  const suren = havuz.search('basınç');
  await durul();
  s.hesaplar.baska = eda;
  await git.connect(`${s.url}/ekip/isler`, 'baska');
  birak();
  assert.deepEqual([(await suren).iids, nolar(havuz)], [[], [33]]);
  await git.leave();
  assert.equal((await havuz.search('basınç')).problem, 'Önce Ayarlar’dan GitLab projesini bağla.');
});

// Tarayıcıdan dönüş

test('sıradan pencere geçişi hiçbir okuma başlatmaz', async () => {
  const { havuz, saat } = await kur();
  for (let i = 0; i < 10; i++) {
    havuz.blur();
    await saat.ilerle(3000);
    havuz.focus();
  }
  await saat.ilerle(20 * DK);
  assert.deepEqual([s.istekler.length, saat.bekleyen], [0, 0]);
});

test('form açıldıktan sonraki ilk dönüş tek okuma yapar, sonraki geçişler yapmaz', async () => {
  const { havuz, saat, durul } = await kur();
  await havuz.fresh();
  assert.equal(s.istekler.length, 1);
  saat.simdi += 2 * DK;
  havuz.opened();
  // Odak hiç gitmediyse dönüş de yoktur.
  havuz.focus();
  await saat.ilerle(0);
  assert.equal(s.istekler.length, 1);
  havuz.blur();
  yeniIs();
  await saat.ilerle(3 * DK);
  havuz.focus();
  await saat.ilerle(0);
  await durul();
  assert.deepEqual([s.istekler.length, nolar(havuz).includes(90)], [2, true], 'bilgi sessizce tazelendi');
  for (let i = 0; i < 10; i++) {
    havuz.blur();
    await saat.ilerle(2 * DK);
    havuz.focus();
  }
  assert.deepEqual([s.istekler.length, saat.bekleyen], [2, 0]);
});

test('dakika sınırı dolmadıysa dönüş okuması tek bekleyen olur, güncel okuma gelirse düşer', async () => {
  const { havuz, saat, ekip, durul } = await kur();
  await havuz.fresh();
  havuz.opened();
  havuz.blur();
  await saat.ilerle(20_000);
  havuz.focus();
  for (let i = 0; i < 10; i++) { havuz.blur(); havuz.focus(); }
  assert.deepEqual([s.istekler.length, saat.bekleyen], [1, 1]);
  await saat.ilerle(39_999);
  assert.equal(s.istekler.length, 1);
  await saat.ilerle(1);
  await durul();
  assert.deepEqual([s.istekler.length, saat.bekleyen], [2, 0]);
  // Beklerken GitLab sekmesi okuduysa ikinci okumaya gerek kalmaz.
  havuz.opened();
  havuz.blur();
  havuz.focus();
  assert.equal(saat.bekleyen, 1);
  await saat.ilerle(10_000);
  await ekip.read();
  s.istekler = [];
  await saat.ilerle(5 * DK);
  assert.deepEqual([s.istekler, saat.bekleyen], [[], 0]);
});

test('arka planda okunan açık liste, kullanıcının beklediği tek sayfayı geciktirmez', async () => {
  const { havuz, saat, durul } = await kur();
  havuz.tick();
  await durul();
  const liste = s.istekler.length;
  assert.ok(liste > 0);
  await saat.ilerle(10_000);
  havuz.opened();
  havuz.blur();
  yeniIs();
  havuz.focus();
  await durul();
  assert.deepEqual([s.istekler.length, nolar(havuz).includes(90), saat.bekleyen], [liste + 1, true, 0], 'formdan dönünce yeni iş hemen bilinir');
});

test('on dakikadan sonraki dönüş, kapanan bağlantı ve değişen hesap okuma başlatmaz', async () => {
  const { havuz, saat, git } = await kur();
  havuz.opened();
  havuz.blur();
  await saat.ilerle(10 * DK + 1);
  havuz.focus();
  await saat.ilerle(2 * DK);
  assert.equal(s.istekler.length, 0, 'işaretin süresi doldu');
  havuz.opened();
  havuz.blur();
  s.hesaplar.baska = eda;
  await git.connect(`${s.url}/ekip/isler`, 'baska');
  s.istekler = [];
  havuz.focus();
  await saat.ilerle(2 * DK);
  assert.equal(s.istekler.length, 0, 'işaret eski hesabındı');
  havuz.opened();
  havuz.blur();
  await git.leave();
  s.istekler = [];
  havuz.focus();
  await saat.ilerle(2 * DK);
  assert.deepEqual([s.istekler.length, saat.bekleyen], [0, 0]);
});

test('ek okuma kayıtlara, Planım önerilerine ve ekibin önbelleğine hiçbir şey yazmaz', async () => {
  const { havuz, records, ekip } = await kur(), once = structuredClone({ durum: records.own.state, rev: records.own.rev, gecmis: records.own.history().length });
  await havuz.fresh();
  assert.ok(nolar(havuz).includes(31));
  assert.deepEqual({ durum: records.own.state, rev: records.own.rev, gecmis: records.own.history().length }, once);
  assert.deepEqual([knownIssues(records.own.state).map((x) => x.link!.iid).sort(), ekip.peek().team], [[12, 18, 53], null]);
  // Yazacak yolu kaynakta da yoktur.
  for (const ad of ['main/issue-pool.ts', 'core/pool.ts', 'core/match.ts', 'core/assist.ts']) assert.doesNotMatch(kaynak(ad), /absorb|external\(|\.run\(|setMeta|execute\(/, ad);
  assert.doesNotMatch(kaynak('main/assist-link.ts'), /absorb|external\(|\.run\(|setMeta|execute\(/);
});
