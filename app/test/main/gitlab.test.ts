import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Refusal } from '../../src/core/commands.ts';
import { GitLab } from '../../src/main/gitlab.ts';
import { GitLabLink } from '../../src/main/gitlab-link.ts';
import { Records } from '../../src/main/records.ts';
import { ahmet, deniz } from '../ekip-ornek.ts';
import { ANAHTAR, sahteGitLab, sahteIs } from '../sahte-gitlab.ts';
import { an, gun, PZT } from '../core/yardim.ts';
import { bellek } from './kasa.ts';

const s = await sahteGitLab(), temizlik: (() => void)[] = [];
beforeEach(() => Object.assign(s, { hesaplar: { [ANAHTAR]: deniz }, istekler: [], isler: [], birlesenler: [], olaylar: [], wikiler: {}, etiketler: [], araya: null }));
after(async () => {
  temizlik.forEach((is) => is());
  await s.kapat();
});
const oku = (git: GitLab, bagli = new Map<string, number[]>(), onerilen: number[] = []) => git.read('ekip/isler', bagli, onerilen, gun(-14));
const itiraz = (parca: RegExp) => (e: unknown) => e instanceof Refusal && parca.test(e.message);

test('yalnız GET gönderilir, anahtar başlıkta gider, adreste görünmez', async () => {
  s.isler = [sahteIs(s, 1, 'X — bir')];
  s.olaylar = [{ project_id: 8, action_name: 'pushed', created_at: '2026-12-21T06:00:00Z', push_data: { commit_count: 1, ref: 'main', ref_type: 'branch', commit_title: 'c' } }];
  await oku(new GitLab({ url: s.url, token: ANAHTAR }), new Map([['ekip/isler', [9]], ['gomulu/ecu', [4]]]));
  assert.ok(s.istekler.length >= 6);
  assert.deepEqual([...new Set(s.istekler.map((x) => x.yontem))], ['GET']);
  assert.ok(s.istekler.every((x) => x.anahtar === ANAHTAR && !x.yol.includes(ANAHTAR)));
  // Kaynakta tek yazma yolu vardır: süre ekler ya da siler, onu da yalnız time-send.ts çağırır.
  const kaynak = fs.readdirSync(path.join(import.meta.dirname, '../../src/main')).filter((x) => x.endsWith('.ts')).map((dosya) => [dosya, fs.readFileSync(path.join(import.meta.dirname, '../../src/main', dosya), 'utf8')] as const);
  const gecen = (parca: RegExp) => kaynak.filter(([, metin]) => parca.test(metin)).map(([dosya]) => dosya);
  const git = kaynak.find(([dosya]) => dosya === 'gitlab.ts')![1];
  assert.deepEqual(git.match(/#fetch\(|'(?:POST|PUT|PATCH|DELETE)'|mutation|#change\('?\w+/g), ['#fetch(', "'POST'", "#change('timelogCreate", "#change('timelogDelete", '#change(name', 'mutation'].sort((x, y) => git.indexOf(x) - git.indexOf(y)));
  assert.deepEqual(gecen(/git\.(?:addTime|dropTime)\(/), ['time-send.ts']);
  for (const dosya of ['gitlab-link.ts', 'team-link.ts', 'times.ts', 'issue-pool.ts']) assert.doesNotMatch(kaynak.find(([x]) => x === dosya)![1], /POST|PUT|PATCH|DELETE|\bbody:/, dosya);
});

test('bana atanmış açık işler sayfa sayfa, bağlı olanlar numarasıyla okunur', async () => {
  s.isler = Array.from({ length: 130 }, (_, i) => sahteIs(s, i + 1, `İş ${i + 1}`)).concat(sahteIs(s, 500, 'Kapanan', { state: 'closed', closed_at: '2026-12-21T06:30:00Z' }));
  const { reading } = await oku(new GitLab({ url: s.url, token: ANAHTAR }), new Map([['ekip/isler', [5, 500]]]));
  assert.equal(reading.issues.length, 130);
  assert.deepEqual(reading.linked.map((i) => [i.iid, i.state]), [[500, 'closed']], 'açık listede olan ikinci kez istenmez');
  const ilk = new URL(s.istekler[0]!.yol, s.url).searchParams;
  assert.deepEqual([ilk.get('scope'), ilk.get('state'), ilk.get('order_by'), ilk.get('sort')], ['assigned_to_me', 'opened', 'updated_at', 'desc']);
});

test('gönderimin deposu numarasından bulunur ve bir kez sorulur', async () => {
  const olay = (commit_title: string) => ({ project_id: 8, action_name: 'pushed', created_at: '2026-12-21T06:00:00Z', push_data: { commit_count: 1, ref: 'main', ref_type: 'branch', commit_title } });
  s.olaylar = [olay('a'), olay('b')];
  const git = new GitLab({ url: s.url, token: ANAHTAR });
  const { reading } = await oku(git);
  assert.deepEqual(reading.pushes.map((p) => [p.path, p.push_data.commit_title]), [['gomulu/ecu', 'a'], ['gomulu/ecu', 'b']]);
  await oku(git);
  assert.equal(s.istekler.filter((x) => x.yol === '/api/v4/projects/8').length, 1);
});

test('gönderim izni yoksa işler yine okunur, eksik söylenir', async () => {
  s.isler = [sahteIs(s, 1, 'Bir')];
  s.araya = (yol, yanit) => yol.startsWith('/api/v4/events') && !!yanit.writeHead(403, { 'content-type': 'application/json' }).end('{"error":"insufficient_scope"}');
  const { reading, limited } = await oku(new GitLab({ url: s.url, token: ANAHTAR }));
  assert.deepEqual([reading.issues.length, reading.pushes.length, limited], [1, 0, true]);
});

test('hatalar kullanıcının anlayacağı tek cümledir', async () => {
  await assert.rejects(oku(new GitLab({ url: s.url, token: 'yanlis' })), itiraz(/anahtarı geçersiz/));
  await assert.rejects(new GitLab({ url: s.url, token: ANAHTAR }).project('yok/boyle'), itiraz(/bulunamadı/));
  await assert.rejects(oku(new GitLab({ url: 'http://127.0.0.1:9', token: ANAHTAR })), itiraz(/ulaşılamadı/));
  s.araya = (_, yanit) => !!yanit.writeHead(200, { 'content-type': 'text/html' }).end('<html>Giriş</html>');
  await assert.rejects(oku(new GitLab({ url: s.url, token: ANAHTAR })), itiraz(/GitLab bulunamadı/));
  s.araya = (_, yanit) => !!yanit.writeHead(502).end();
  await assert.rejects(oku(new GitLab({ url: s.url, token: ANAHTAR })), itiraz(/yanıt vermiyor/));
});

test('yönlendirme izlenmez, anahtar başka sunucuya gitmez', async () => {
  const oteki = await sahteGitLab();
  try {
    s.araya = (yol, yanit) => !!yanit.writeHead(302, { location: oteki.url + yol }).end();
    await assert.rejects(oku(new GitLab({ url: s.url, token: ANAHTAR })), itiraz(/yönlendiriyor/));
    assert.deepEqual(oteki.istekler, []);
  } finally {
    await oteki.kapat();
  }
});

test('beklenmeyen biçimdeki yanıt uygulamayı bozmaz', async () => {
  s.isler = [{ project_id: 7, iid: 3, state: 'opened', assignees: [deniz, null, { id: 'x' }] }, { project_id: 7, iid: 'x', assignees: [deniz] }, null as never];
  const { reading } = await oku(new GitLab({ url: s.url, token: ANAHTAR }));
  assert.deepEqual(reading.issues.map((i) => [i.iid, i.title, i.labels, i.description, i.updated_at]), [[3, '', [], null, null]]);
});

// Kayıtlarla birlikte

function kur(kasa = bellek(), klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-git-'))) {
  const saat = { simdi: an(PZT, '09:50') }, records = new Records(klasor, () => saat.simdi);
  const git = new GitLabLink({ records, vault: kasa, now: () => saat.simdi });
  temizlik.push(() => { records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  return { records, git, kasa, saat, klasor };
}
const oneriler = (r: Records) => Object.values(r.own.state.suggestions).filter((x) => x.state === 'open').map((x) => x.title);

test('bağlanınca işler öneri olarak gelir, anahtar kayıtlara yazılmaz', async () => {
  s.isler = [sahteIs(s, 12, 'X — Termokapül okuma')];
  const { records, git, kasa, klasor } = kur();
  await git.connect(`${s.url}/ekip/isler/-/issues`, ANAHTAR);
  assert.deepEqual(oneriler(records), ['X — Termokapül okuma']);
  assert.deepEqual(records.settings.gitlab, { on: true, url: s.url, project: 'ekip/isler', send: true });
  assert.deepEqual([git.status.ready, git.status.busy, git.status.problem, git.status.at], [true, false, null, an(PZT, '09:50')]);
  assert.ok(kasa.icerik!.includes(ANAHTAR));
  assert.equal(records.own.history().length, 0, 'okunan bilgi geçmişi doldurmaz');
  records.own.backupTo(path.join(klasor, 'y.db'));
  for (const ad of fs.readdirSync(klasor)) {
    const yol = path.join(klasor, ad);
    if (fs.statSync(yol).isFile()) assert.ok(!fs.readFileSync(yol).includes(ANAHTAR), ad);
  }
  assert.ok(!JSON.stringify(git.status).includes(ANAHTAR));
});

test('yanlış anahtar ya da adres hiçbir ayarı değiştirmez', async () => {
  const { records, git, kasa } = kur();
  await assert.rejects(git.connect(`${s.url}/ekip/isler`, 'yanlis'), itiraz(/geçersiz/));
  await assert.rejects(git.connect(`${s.url}/ekip/isler`, 'kopyalanmış yanlış metin'), itiraz(/geçersiz/));
  await assert.rejects(git.connect(s.url, ANAHTAR), itiraz(/iş listesinin adresini/));
  await assert.rejects(git.connect(`${s.url}/ekip/isler`, ''), itiraz(/anahtarını yaz/));
  assert.deepEqual([records.settings.gitlab.on, kasa.icerik], [false, null]);
});

test('kayıtlı anahtar yalnız verildiği sunucuya gönderilir', async () => {
  const { records, git } = kur(), oteki = await sahteGitLab();
  try {
    await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
    await assert.rejects(git.connect(`${oteki.url}/ekip/isler`, ''), itiraz(/anahtarını yaz/));
    records.saveSettings({ gitlab: { url: oteki.url } });
    await git.read();
    assert.deepEqual(oteki.istekler, []);
    assert.equal(git.status.ready, false);
    // Aynı sunucuda başka projeye geçmek için anahtarı yeniden yazmak gerekmez.
    records.saveSettings({ gitlab: { url: s.url } });
    await git.connect(`${s.url}/gomulu/ecu`, '');
    assert.equal(records.settings.gitlab.project, 'gomulu/ecu');
  } finally {
    await oteki.kapat();
  }
});

test('on beş dakikada bir okunur, uyarı verildiyse sunucunun dediği kadar beklenir', async () => {
  const { git, saat } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  const say = async (dakika: number) => {
    s.istekler = [];
    saat.simdi += dakika * 60_000;
    await git.tick();
    return s.istekler.length > 0;
  };
  assert.deepEqual([await say(1), await say(13), await say(1), await say(1)], [false, false, true, false]);
  s.araya = (_, yanit) => !!yanit.writeHead(429, { 'retry-after': '3600' }).end();
  assert.equal(await say(15), true);
  assert.match(git.status.problem!, /bekletiyor/);
  s.araya = null;
  assert.deepEqual([await say(30), await say(31)], [false, true]);
  assert.equal(git.status.problem, null);
});

test('bağı olan görevle aynı adı ve etiketleri taşıyan yeni iş bir kez haber verilir, yenilemek ve yeniden açmak tekrarlamaz', async () => {
  const labels = ['S3::Batarya', 'S2::Araç A', 'S1::Test'], haber: unknown[] = [], k = kur();
  s.isler = [sahteIs(s, 31, 'Hat kurulumu', { labels })];
  const dinle = () => new GitLabLink({ records: k.records, vault: k.kasa, now: () => k.saat.simdi, onRivals: (news) => haber.push(news.map((r) => [r.task.title, r.link!.iid, r.issues.map((x) => x.link.iid)])) });
  const git = dinle();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  const { link } = Object.values(k.records.own.state.suggestions)[0]!, { created } = k.records.own.run({ type: 'task.add', title: 'Kalibrasyon', projectId: null, link });
  await git.read();
  assert.deepEqual(haber, []);
  s.isler.push(sahteIs(s, 52, 'Kalibrasyon', { labels }));
  await git.read();
  await git.read();
  await dinle().read();
  assert.deepEqual([haber, k.records.own.state.tasks[created!]!.link!.iid], [[[['Kalibrasyon', 31, [52]]]], 31]);
});

test('tarihsiz işe ilk son gün gelince bir kez haber verilir (S120)', async () => {
  const haber: unknown[] = [], k = kur();
  s.isler = [sahteIs(s, 1, 'Batarya testi', { due_date: null }), sahteIs(s, 2, 'Kalibrasyon', { due_date: null }), sahteIs(s, 3, 'Tarihli iş', { due_date: '2026-12-30' })];
  const dinle = () => new GitLabLink({ records: k.records, vault: k.kasa, now: () => k.saat.simdi, onDated: (news) => haber.push(news.map((x) => [x.link.iid, x.due, x.task])) });
  const git = dinle(), tarih = (iid: number, x: object) => { s.isler = s.isler.map((i) => (i.iid === iid ? { ...i, ...x } : i)); };
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  await git.read();
  assert.deepEqual(haber, [], 'ilk okumadaki tarihler haber değildir');
  const { link } = Object.values(k.records.own.state.suggestions).find((x) => x.link!.iid === 2)!, { created } = k.records.own.run({ type: 'task.add', title: 'Kalibrasyon', projectId: null, link });
  tarih(1, { milestone: { id: 5, title: 'Sürüm 2.4', due_date: '2027-06-30' } });
  tarih(2, { due_date: '2027-01-08' });
  tarih(3, { due_date: '2027-01-02' });
  s.isler.push(sahteIs(s, 4, 'Yeni gelen', { due_date: '2027-01-05' }));
  await git.read();
  await git.read();
  await dinle().read();
  const beklenen = [[[2, '2027-01-08', created], [1, '2027-06-30', null]]];
  assert.deepEqual(haber, beklenen, 'değişen tarih, yeni iş ve yeniden okuma haber değildir');
  // Tarih kalkıp yeniden gelirse ilk kez gelmiş sayılmaz.
  tarih(1, { milestone: null });
  await git.read();
  tarih(1, { due_date: '2027-07-03' });
  await git.read();
  assert.deepEqual(haber, beklenen);
});

test('yeniden açılınca anahtar kasadan gelir, okunamazsa yeniden istenir', async () => {
  const ilk = kur();
  await ilk.git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  const ikinci = new GitLabLink({ records: ilk.records, vault: ilk.kasa, now: () => ilk.saat.simdi });
  s.isler = [sahteIs(s, 1, 'Yeni iş')];
  await ikinci.read();
  assert.deepEqual([ikinci.status.ready, oneriler(ilk.records)], [true, ['Yeni iş']]);
  const bos = new GitLabLink({ records: ilk.records, vault: bellek(), now: () => ilk.saat.simdi });
  s.istekler = [];
  await bos.read();
  assert.deepEqual([bos.status.ready, s.istekler.length], [false, 0]);
});

test('bozulmuş anahtar dosyası okumayı düşürmez, anahtar yeniden istenir', async () => {
  const { records, kasa, git, saat } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  kasa.icerik = 'bozuk';
  const yeni = new GitLabLink({ records, vault: kasa, now: () => saat.simdi });
  await yeni.read();
  assert.deepEqual([yeni.status.ready, yeni.status.problem], [false, 'Erişim anahtarını yeniden yaz.']);
});

test('ulaşılamayınca eldeki öneriler durur, sorun yalnız durumda yazar', async () => {
  s.isler = [sahteIs(s, 1, 'Bir')];
  const { records, git } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  s.araya = (_, yanit) => !!yanit.writeHead(503).end();
  await git.read();
  assert.deepEqual(oneriler(records), ['Bir']);
  assert.match(git.status.problem!, /yanıt vermiyor/);
  assert.equal(git.status.at, an(PZT, '09:50'), 'son başarılı okuma saati durur');
});

test('bağlantı kesilince anahtar ve öneriler silinir', async () => {
  s.isler = [sahteIs(s, 1, 'Bir')];
  const { records, git, kasa } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  await git.leave();
  assert.deepEqual([kasa.icerik, oneriler(records), records.settings.gitlab.on, git.status.ready], [null, [], false, false]);
  s.istekler = [];
  await git.tick();
  assert.deepEqual(s.istekler, []);
});

test('GitLab’dan alınan iş burada biter, değişir ve silinir, GitLab’a hiçbir şey gitmez', async () => {
  s.isler = [1, 2, 3].map((iid) => sahteIs(s, iid, `İş ${iid}`, { due_date: gun(3), description: '- [ ] Ölç\n- [ ] Yaz' }));
  const { records, git, saat } = kur(), { own } = records;
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  const [biten, degisen, silinen] = [1, 2, 3].map((iid) => own.run({ type: 'suggestion.take', id: `gl:is:ekip/isler#${iid}` }).created!);
  own.run({ type: 'task.done', id: biten!, done: true });
  own.run({ type: 'task.edit', id: degisen!, title: 'Benim adım', due: gun(1) });
  own.run({ type: 'step.done', id: degisen!, step: own.state.tasks[degisen!]!.steps[0]!.items[0]!.id, done: true });
  own.run({ type: 'task.remove', id: silinen! });
  const yerel = () => {
    const { tasks } = own.state, d = tasks[degisen!]!;
    return [!!tasks[biten!]!.doneAt, d.title, d.due, d.steps[0]!.items.map((x) => !!x.doneAt), tasks[silinen!], oneriler(records)];
  };
  const beklenen = [true, 'Benim adım', gun(1), [true, false], undefined, []];
  assert.deepEqual(yerel(), beklenen);
  // GitLab’da iş hâlâ açık, adı ve son günü eski. Yeniden okumak buradakini geri almaz.
  saat.simdi += 20 * 60_000;
  await git.tick();
  assert.deepEqual(yerel(), beklenen);
  assert.deepEqual([...new Set(s.istekler.map((x) => x.yontem))], ['GET']);
});

test('proje wiki’sinin sayfaları yalnız bağlı sunucudan okunur', async () => {
  s.wikiler = { 'projects/gomulu/ecu': [{ slug: 'home', title: 'home', format: 'markdown' }, { slug: 'Test-adımları', title: 'Test adımları', format: 'markdown' }, { slug: 3 }] };
  const { git } = kur(), ecu = `${s.url}/gomulu/ecu/-/wikis/home`;
  assert.equal(await git.wiki(ecu), null, 'GitLab bağlı değilken liste yok, bağlantı yine açılır');
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  s.istekler = [];
  assert.deepEqual(await git.wiki(ecu), [{ title: 'Test adımları', url: `${s.url}/gomulu/ecu/-/wikis/Test-ad%C4%B1mlar%C4%B1` }]);
  assert.deepEqual(s.istekler.map((x) => [x.yontem, x.yol.split('?')[0]]), [['GET', '/api/v4/projects/gomulu%2Fecu/wikis']]);
  s.istekler = [];
  for (const baska of ['https://baska.test/a/b/-/wikis/home', 'obsidian://open?vault=Wiki']) assert.equal(await git.wiki(baska), null);
  assert.deepEqual(s.istekler, []);
  await assert.rejects(git.wiki(`${s.url}/gomulu/yok/-/wikis/home`), itiraz(/wiki okunamadı/));
});

test('okuma sürerken yapılan değişiklik ezilmez', async () => {
  const { records, git } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  s.isler = [sahteIs(s, 1, 'Bir')];
  const okuma = git.read();
  records.own.run({ type: 'task.add', title: 'Araya giren', projectId: null });
  await okuma;
  assert.deepEqual(Object.values(records.own.state.tasks).map((t) => t.title), ['Araya giren']);
  assert.deepEqual(oneriler(records), ['Bir']);
});

test('başka sunucuya geçilince kullanıcı numarası aynı olsa da öncekinin önerileri kalmaz, görevin bağı durur', async () => {
  const oteki = await sahteGitLab();
  try {
    // İki sunucuda aynı yol, aynı iş numaraları ve aynı kullanıcı numarası.
    s.isler = [sahteIs(s, 1, 'Geçilen'), sahteIs(s, 2, 'Alınan'), sahteIs(s, 3, 'Bekleyen')];
    oteki.isler = [sahteIs(oteki, 1, 'Öteki bir'), sahteIs(oteki, 2, 'Öteki iki', { due_date: gun(5) })];
    const { records, git, saat } = kur(), { own } = records;
    await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
    own.run({ type: 'suggestion.skip', id: 'gl:is:ekip/isler#1' });
    const gorev = own.run({ type: 'suggestion.take', id: 'gl:is:ekip/isler#2' }).created!, bag = own.state.tasks[gorev]!.link;
    // Yeni sunucu okunamasa bile eskisinin önerileri onunmuş gibi durmaz.
    oteki.araya = (yol, yanit) => yol.includes('/issues') && !!yanit.writeHead(503).end();
    await git.connect(`${oteki.url}/ekip/isler`, ANAHTAR);
    assert.deepEqual([Object.keys(own.state.suggestions), git.status.at], [[], null], 'son okuma da öncekinindir');
    oteki.araya = null;
    saat.simdi += 20 * 60_000;
    await git.tick();
    assert.deepEqual([oneriler(records).sort(), own.state.tasks[gorev]!.link, own.state.tasks[gorev]!.due], [['Öteki bir', 'Öteki iki'], bag, null]);
    assert.ok(!oteki.istekler.some((x) => x.yol.includes('iids')), 'eski sunucunun numaraları yenisine sorulmaz');
  } finally {
    await oteki.kapat();
  }
});

// Bırakılan hesap geri almayla dönmez

/** Bağlı bir projede bir geçilen, bir alınan ve bir bekleyen iş ile bir gönderim. */
async function batarya() {
  const k = kur(), { own } = k.records;
  const p = own.run({ type: 'project.add', name: 'Batarya', color: '#6de9c0', icon: 'chip' }).created!;
  own.run({ type: 'project.edit', id: p, repos: ['gomulu/ecu'] });
  s.isler = [1, 2, 3].map((iid) => sahteIs(s, iid, `Batarya — İş ${iid}`));
  s.olaylar = [{ project_id: 8, action_name: 'pushed', created_at: '2026-12-21T06:00:00Z', push_data: { commit_count: 1, ref: 'main', ref_type: 'branch', commit_title: 'c' } }];
  await k.git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  own.run({ type: 'suggestion.skip', id: 'gl:is:ekip/isler#1' });
  const gorev = own.run({ type: 'suggestion.take', id: 'gl:is:ekip/isler#2' }).created!, alindi = own.history()[0]!.id;
  /** Projenin geri gelen yanları: görevi, onun bağı ve dışarıdan okunanlar. */
  const kalan = () => {
    const { projects, tasks, suggestions, activities } = own.state;
    return [!!projects[p], tasks[gorev]?.link?.iid ?? null, Object.values(suggestions).map((x) => [x.link!.iid, x.state] as const).sort((a, b) => a[0] - b[0]), Object.keys(activities).length];
  };
  return { ...k, own, p, gorev, alindi, kalan, sil: () => own.run({ type: 'project.remove', id: p }) };
}
const HEPSI = [true, 2, [[1, 'skipped'], [2, 'taken'], [3, 'open']], 1], YALNIZ_YEREL = [true, 2, [], 0], SILINMIS = [false, null, [], 0];

test('bağlantı sürerken silinen proje geri alınınca önerileri de geçilen ve alınan hâliyle döner', async () => {
  const { own, git, kalan, sil } = await batarya();
  for (const ne of ['okumadan sonra', 'aynı hesaba yeniden bağlanınca']) {
    sil();
    assert.deepEqual(kalan(), SILINMIS);
    own.undo();
    assert.deepEqual(kalan(), HEPSI, ne);
    await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  }
});

test('kesilen bağlantının önerileri geri almayla, yinelemeyle ve geçmişe dönüşle gelmez; proje, görev ve bağı gelir', async () => {
  const { own, git, kalan, sil, alindi, records, klasor } = await batarya();
  sil();
  await git.leave();
  own.undo();
  assert.deepEqual(kalan(), YALNIZ_YEREL);
  own.redo();
  assert.deepEqual(kalan(), SILINMIS);
  own.undo();
  assert.deepEqual(kalan(), YALNIZ_YEREL);
  own.redo();
  own.rewind(alindi);
  assert.deepEqual(kalan(), YALNIZ_YEREL, 'geçmişteki ana dönünce de');
  own.undo();
  assert.deepEqual(kalan(), SILINMIS);
  // Program kapanıp açılınca ve yedekten dönünce de unutulmaz.
  own.backupTo(path.join(klasor, 'yedek.db'));
  records.restore(path.join(klasor, 'yedek.db'));
  own.rewind(alindi);
  assert.deepEqual(kalan(), YALNIZ_YEREL);
});

test('başka hesaba ya da projeye geçilince öncekinin önerileri geri almayla gelmez, yenisininki yerinde kalır', async () => {
  const { own, git, kalan, sil, p } = await batarya();
  s.hesaplar.oteki = ahmet;
  sil();
  s.isler = [...s.isler, sahteIs(s, 9, 'Ahmet’in işi', { assignees: [ahmet] })];
  s.olaylar = [];
  await git.connect(`${s.url}/ekip/isler`, 'oteki');
  const yeni = [[9, 'open']];
  assert.deepEqual(kalan(), [false, null, yeni, 0]);
  own.undo();
  assert.deepEqual(kalan(), [true, 2, yeni, 0]);
  // Yeni hesabın kendi önerisi, onun döneminde silinen projeyle birlikte geri gelir.
  s.isler.push(sahteIs(s, 10, 'Batarya — Ahmet’in ikinci işi', { assignees: [ahmet] }));
  await git.read();
  assert.equal(own.state.suggestions['gl:is:ekip/isler#10']!.projectId, p);
  sil();
  own.undo();
  assert.deepEqual(kalan(), [true, 2, [[9, 'open'], [10, 'open']], 0]);
  // Aynı hesapla başka projeye geçilince önceki projenin işleri de geride kalır.
  sil();
  s.projeler[7] = 'ekip/baska';
  s.isler = [];
  await git.connect(`${s.url}/ekip/baska`, '');
  own.undo();
  s.projeler[7] = 'ekip/isler';
  assert.deepEqual(kalan(), YALNIZ_YEREL);
});

test('başka hesabın önerileriyle alınmış yedeğe dönülünce ilk okuma onları kaldırır, geri alma da getirmez', async () => {
  const { own, git, kalan, sil, records, klasor, saat } = await batarya(), yedek = path.join(klasor, 'yedek.db');
  sil();
  own.undo();
  own.backupTo(yedek);
  s.hesaplar.oteki = ahmet;
  s.olaylar = [];
  await git.connect(`${s.url}/ekip/isler`, 'oteki');
  records.restore(yedek);
  assert.deepEqual(kalan(), HEPSI);
  saat.simdi += 20 * 60_000;
  await git.tick();
  assert.deepEqual(kalan(), YALNIZ_YEREL);
  own.redo();
  own.undo();
  assert.deepEqual(kalan(), YALNIZ_YEREL);
});

test('eski sürümde kesilmiş bağlantının önerileri de geri almayla gelmez', async () => {
  const { own, git, kalan, sil, records, kasa, saat } = await batarya();
  sil();
  await git.leave();
  // 1.6.0 bağlantının kesildiğini kayda yazmıyordu.
  own.setMeta('cuts', undefined);
  void new GitLabLink({ records, vault: kasa, now: () => saat.simdi });
  own.undo();
  assert.deepEqual(kalan(), YALNIZ_YEREL);
});

// Yarım okuma

/** Son değişenden eskiye `n` iş: #1 listenin başında, #n sonundadır. */
const cok = (n: number, ilk = 1) => Array.from({ length: n }, (_, i) => sahteIs(s, ilk + i, `İş ${ilk + i}`, { updated_at: new Date(Date.UTC(2026, 11, 20) - i * 60_000).toISOString() }));
const enYeni = (iid: number, dakika = 1) => Object.assign(s.isler.find((i) => i.iid === iid)!, { updated_at: new Date(Date.UTC(2026, 11, 20) + dakika * 60_000).toISOString() });
const hali = (r: Records, iid: number) => r.own.state.suggestions[`gl:is:ekip/isler#${iid}`]?.state;
const gec = (r: Records, iid: number) => r.own.run({ type: 'suggestion.skip', id: `gl:is:ekip/isler#${iid}` });
const sayfalar = () => s.istekler.map((x) => new URL(x.yol, s.url)).filter((u) => u.pathname.endsWith('/issues')).map((u) => [u.searchParams.get('page'), u.searchParams.getAll('iids[]').length]);

test('beş yüz işten sonrası okunmaz: listede görünmeyen geçilmiş iş unutulmaz, gerçekten kapanan ve devredilen düşer', async () => {
  s.isler = cok(500);
  const { records, git } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  gec(records, 500);
  s.istekler = [];
  await git.read();
  assert.deepEqual([hali(records, 500), sayfalar().length], ['skipped', 5], 'beş yüz iş tamdır, ek istek gitmez');
  // Bir iş daha gelince son sıradaki listenin dışında kalır. Numarasıyla sorulur.
  s.isler.push(sahteIs(s, 501, 'Yeni iş'));
  enYeni(501);
  s.istekler = [];
  await git.read();
  assert.deepEqual([hali(records, 500), hali(records, 501), oneriler(records).length], ['skipped', 'open', 500]);
  assert.deepEqual(sayfalar(), [['1', 0], ['2', 0], ['3', 0], ['4', 0], ['5', 0], ['1', 1]]);
  // Güncellenip ilk sayfaya gelince de geçilmiş durur.
  enYeni(500, 2);
  await git.read();
  assert.deepEqual([hali(records, 500), hali(records, 499)], ['skipped', 'open']);
  // Listenin dışındaki biri başkasına geçer, biri kapanır.
  s.isler.push(sahteIs(s, 502, 'Daha yeni'));
  enYeni(502, 3);
  Object.assign(s.isler.find((i) => i.iid === 499)!, { assignees: [ahmet] });
  Object.assign(s.isler.find((i) => i.iid === 498)!, { state: 'closed' });
  await git.read();
  assert.deepEqual([499, 498, 497, 500, 502].map((n) => hali(records, n)), [undefined, undefined, 'open', 'skipped', 'open']);
});

test('sayfa bilgisi gelmezse dolu sayfanın ardına bakılır, hep aynı sayfayı veren sunucuda eskiler durur', async () => {
  const json = { 'content-type': 'application/json' }, { records, git } = kur();
  s.isler = cok(150);
  const sayfa = (yol: string) => { const q = new URL(yol, s.url).searchParams; return { no: Number(q.get('page')), numarali: q.has('iids[]') }; };
  s.araya = (yol, yanit) => yol.includes('/issues?') && !sayfa(yol).numarali && !!yanit.writeHead(200, json).end(JSON.stringify(s.isler.slice((sayfa(yol).no - 1) * 100, sayfa(yol).no * 100)));
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  assert.equal(oneriler(records).length, 150);
  gec(records, 150);
  await git.read();
  assert.equal(hali(records, 150), 'skipped');
  // Sayfa numarasını tanımayan sunucu.
  s.araya = (yol, yanit) => yol.includes('/issues?') && !sayfa(yol).numarali && !!yanit.writeHead(200, json).end(JSON.stringify(s.isler.slice(0, 100)));
  s.istekler = [];
  await git.read();
  assert.deepEqual([hali(records, 150), hali(records, 149), oneriler(records).length], ['skipped', 'open', 149]);
  assert.deepEqual(sayfalar(), [['1', 0], ['2', 0], ['1', 50]], 'aynı sayfa yeniden istenmez');
});

test('okurken bir iş kapanınca sayfa sınırından kayan iş silinmiş sayılmaz', async () => {
  s.isler = cok(120);
  const { records, git } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  gec(records, 101);
  s.araya = (yol) => {
    // İkinci sayfa istenirken ilk sayfadan biri kapanır, 101. iş ilk sayfaya kayar ve hiç görünmez.
    if (/scope=assigned_to_me.*[?&]page=2/.test(yol)) s.isler.find((i) => i.iid === 7)!.state = 'closed';
    return false;
  };
  await git.read();
  assert.deepEqual([hali(records, 101), oneriler(records).length], ['skipped', 119]);
  s.araya = null;
  await git.read();
  assert.deepEqual([hali(records, 101), hali(records, 7), oneriler(records).length], ['skipped', undefined, 118]);
});

test('numarasıyla sorulan işlerin sayısı sınırlıdır, sığmayana sonraki okumada sıra gelir', async () => {
  s.isler = cok(500);
  const { records, git } = kur();
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  // Üç yüz işin hepsi başkasına geçti, yerlerine daha yenileri geldi.
  for (const i of s.isler.slice(200)) i.assignees = [ahmet];
  s.isler.push(...cok(320, 601));
  const kalan = () => Object.values(records.own.state.suggestions).filter((x) => x.link!.iid > 200 && x.link!.iid <= 500).length;
  s.istekler = [];
  await git.read();
  assert.deepEqual([kalan(), sayfalar().slice(5)], [100, Array(4).fill(['1', 50])]);
  s.istekler = [];
  await git.read();
  assert.deepEqual([kalan(), hali(records, 200), hali(records, 880), sayfalar().slice(5)], [0, 'open', 'open', [['1', 50], ['1', 50]]]);
});

test('projenin S3 etiketleri bütün sayfalarıyla okunur, kayıtlara yazılmaz', async () => {
  const { records, git } = kur();
  await assert.rejects(git.labels(), itiraz(/Önce GitLab’a bağlan/));
  assert.deepEqual(s.istekler, []);
  s.etiketler = [{ name: 'S1::Yazılım', open_issues_count: 9 }, { name: 'Acil', open_issues_count: 2 }, ...Array.from({ length: 130 }, (_, i) => ({ name: `S3::Kart ${i}`, open_issues_count: i })), { name: 'S3::Sayısız' }];
  await git.connect(`${s.url}/ekip/isler`, ANAHTAR);
  s.istekler = [];
  const once = records.own.state, okunan = await git.labels();
  assert.deepEqual([okunan.length, okunan[0], okunan[129], okunan.at(-1)], [131, { name: 'S3::Kart 0', open: 0 }, { name: 'S3::Kart 129', open: 129 }, { name: 'S3::Sayısız', open: null }]);
  assert.equal(records.own.state, once);
  assert.deepEqual(s.istekler.map((x) => [x.yontem, new URL(x.yol, s.url).searchParams.get('page')]), [['GET', '1'], ['GET', '2']]);
  // Sayfalardan biri gelmezse yarım liste tamammış gibi dönmez.
  s.araya = (yol, yanit) => yol.includes('page=2') && !!yanit.writeHead(502).end();
  await assert.rejects(git.labels(), itiraz(/yanıt vermiyor/));
  s.araya = null;
  s.etiketler = null;
  await assert.rejects(git.labels(), itiraz(/okuma izni yok/));
});
