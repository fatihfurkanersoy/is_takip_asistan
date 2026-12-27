import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as bekle } from 'node:timers/promises';
import { knownIssues, unplaced } from '../../src/core/gitlab.ts';
import type { TeamBox } from '../../src/core/protocol.ts';
import { START_CHOICE, teamView, type Team } from '../../src/core/team.ts';
import { addDays } from '../../src/core/dates.ts';
import { LIMITS } from '../../src/core/assist-limits.ts';
import { GitLab } from '../../src/main/gitlab.ts';
import { GitLabLink } from '../../src/main/gitlab-link.ts';
import { Records } from '../../src/main/records.ts';
import { TeamLink, type TeamNews } from '../../src/main/team-link.ts';
import { sweep } from '../../src/main/update.ts';
import { gelene } from '../bekle.ts';
import { ahmet, BUGUN, deniz, eda, ornekIs, osman, uyeler, type OrnekKisi } from '../ekip-ornek.ts';
import { ANAHTAR, ekibiKur, ekipIsi, sahteGitLab } from '../sahte-gitlab.ts';
import { an } from '../core/yardim.ts';
import { bellek } from './kasa.ts';

const s = await sahteGitLab(), temizlik: (() => void)[] = [];
beforeEach(() => ekibiKur(s));
after(async () => {
  temizlik.forEach((is) => is());
  await s.kapat();
});

/** Uygulamadaki gibi: kişisel okuma ile ekip okuması aynı istemciyi paylaşır, ekip okumasına kayıtlar verilmez. */
function kur(kasa = bellek(), klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-ekip-'))) {
  const saat = { simdi: an(BUGUN, '09:50') }, now = () => saat.simdi, records = new Records(klasor, now), haberler: TeamNews[] = [], sorunlar: unknown[] = [], araliklar: number[] = [];
  const git: GitLabLink = new GitLabLink({ records, vault: kasa, now, onAccount: () => ekip.reset() });
  const ekip = new TeamLink({
    place: () => records.settings.gitlab, client: () => git.client(), folder: path.join(klasor, 'sistem'), now, pause: async (ms) => { araliklar.push(ms); }, log: (_, e) => sorunlar.push(e), onNews: (x) => haberler.push(x),
    load: () => records.own.getMeta('team'), save: (x) => records.own.setMeta('team', x),
  });
  temizlik.push(() => { records.close(); fs.rmSync(klasor, { recursive: true, force: true }); });
  const son = <K extends keyof TeamBox>(alan: K) => haberler.findLast((x) => alan in x)?.[alan] as TeamBox[K];
  /** Sekmeyi açar ve süren okumayı bekler. */
  const ac = async () => { const ilk = await ekip.open(); await ekip.read(); return ilk; };
  return { records, git, ekip, saat, kasa, klasor, haberler, sorunlar, araliklar, son, ac, bagla: (anahtar = ANAHTAR, proje = 'ekip/isler') => git.connect(`${s.url}/${proje}`, anahtar) };
}
const nolar = (t: Team | null) => t!.issues.map((i) => i.iid).sort((a, b) => a - b);
const kim = (t: Team | null, iid: number) => { const i = t!.issues.find((x) => x.iid === iid)!; return [i.assigned, i.mentioned]; };
const yollar = (parca: string) => s.istekler.filter((x) => x.yol.includes(parca)).map((x) => decodeURIComponent(x.yol));
const GUN = 86_400_000;
const HEPSI = { ...START_CHOICE, people: null, text: '', label: null, late: false };
/** Kişisel kayıtların tamamı: öneriler, görevler, bağlar, sayılar ve geçmiş. */
const kisisel = (r: Records) => structuredClone({
  durum: r.own.state, oneriler: knownIssues(r.own.state).map((x) => x.id), yeri: unplaced(r.own.state), gecmis: r.own.history().length, rev: r.own.rev,
});

test('ekip okuması bütün açık işleri getirir, kapalı ve tamamlanmış iş gelmez', async () => {
  const { bagla, ac, son, ekip, sorunlar } = kur();
  await bagla();
  s.istekler = [];
  const ilk = await ac();
  assert.deepEqual([ilk.team, ilk.status.ready, ilk.status.reading], [null, true, 'issues'], 'ilk açılış beklemeden döner, okuma sürer');
  const t = son('team')!;
  assert.deepEqual(nolar(t), [1, 2, 38, 42, 47, 49, 52, 56, 61, 67, 71, 75]);
  assert.deepEqual([t.me, t.people.map((p) => p.username), t.gaps, t.at], [deniz.id, ['deniz', 'ahmet', 'osman', 'eda'], { members: false, notes: 0 }, an(BUGUN, '09:50')]);
  assert.deepEqual([kim(t, 56), kim(t, 75), kim(t, 49), kim(t, 42)], [[[eda.id], [deniz.id]], [[], []], [[ahmet.id], []], [[osman.id], []]]);
  assert.equal(t.issues[0]!.url, `${s.url}/ekip/isler/-/issues/${t.issues[0]!.iid}`, 'adres bağlı sunucudan kurulur');
  assert.deepEqual([ekip.status, sorunlar], [{ ready: true, reading: null, problem: null, denied: false }, []]);
  const v = teamView(t, HEPSI, BUGUN);
  assert.deepEqual([v.issues.length, v.groups.reduce((n, g) => n + g.lines.length, 0), v.late, v.undated], [10, 16, 2, 2]);
});

test('yalnız GET gönderilir; açıklama ve yorum metni ne arayüze ne önbelleğe geçer', async () => {
  const { bagla, ac, haberler, klasor } = kur();
  await bagla();
  s.istekler = [];
  await ac();
  assert.deepEqual([...new Set(s.istekler.map((x) => x.yontem))], ['GET']);
  assert.ok(s.istekler.every((x) => x.anahtar === ANAHTAR && !x.yol.includes(ANAHTAR)));
  const liste = new URL(yollar('/issues?')[0]!, s.url).searchParams;
  assert.deepEqual([liste.get('state'), liste.get('scope')], ['opened', 'all']);
  assert.deepEqual(yollar('/notes').map((y) => y.split('?')[0]), ['/api/v4/projects/ekip/isler/issues/56/notes'], 'yorumu olmayan iş için istek gitmez');
  const dosya = fs.readFileSync(path.join(klasor, 'sistem/ekip.json'), 'utf8');
  for (const metin of [JSON.stringify(haberler), dosya]) for (const gizli of ['ölçümü tekrar', 'proje çalışanı', 'mermaid', ANAHTAR]) assert.ok(!metin.includes(gizli), gizli);
});

test('kişisel öneriler ekip okumasından etkilenmez', async () => {
  const { bagla, ac, ekip, records, saat, git } = kur(), { own } = records;
  own.run({ type: 'task.add', title: 'Besleme kontrolü', projectId: null });
  await bagla();
  own.run({ type: 'suggestion.skip', id: 'gl:is:ekip/isler#52' });
  own.run({ type: 'suggestion.take', id: 'gl:is:ekip/isler#1' });
  const once = kisisel(records);
  assert.deepEqual(once.oneriler.sort(), ['gl:is:ekip/isler#47', 'gl:is:ekip/isler#52']);
  await ac();
  await ekip.read(true);
  saat.simdi += 6 * 60_000;
  await ekip.read();
  assert.deepEqual(kisisel(records), once, 'bütün açık işler okundu, kayıtlarda hiçbir şey değişmedi');
  for (const iid of [49, 42, 71, 75, 67]) assert.ok(!JSON.stringify(once.durum).includes(`#${iid}`), `#${iid}`);
  assert.equal(Object.values(own.state.tasks).find((t) => t.title === 'Besleme kontrolü')!.link, null, 'başkasının aynı adlı işi yerel göreve bağlanmaz');
  // Kişisel okuma kendi yolundan aynı sonucu verir.
  await git.read();
  assert.deepEqual([kisisel(records).oneriler.sort(), kisisel(records).durum.tasks], [once.oneriler, once.durum.tasks]);
});

test('ekip okumasının kayıtlara giden yolu kaynakta da yoktur', () => {
  const oku = (ad: string) => fs.readFileSync(path.join(import.meta.dirname, '../../src', ad), 'utf8').replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');
  const metin = oku('main/team-link.ts');
  assert.doesNotMatch(metin, /absorb|records|\.own\b|external\(|\.run\(|core\/(?:gitlab|commands|model)\.ts/);
  assert.doesNotMatch(oku('core/team.ts'), /absorb|core\/|\.\/(?:gitlab|commands|model|plan)\.ts/);
  assert.equal(oku('main/gitlab-link.ts').match(/absorb\(/g)!.length, 1, 'önerilere tek yerden girilir');
});

test('atama başkasına geçince öneri düşer, iş ekipte yeni sahibinde kalır', async () => {
  const { bagla, ac, son, records, git } = kur(), { own } = records;
  await bagla();
  own.run({ type: 'suggestion.take', id: 'gl:is:ekip/isler#1' });
  const alinan = structuredClone(own.state.tasks);
  assert.deepEqual(knownIssues(own.state).map((x) => x.link!.iid).sort(), [47, 52]);
  Object.assign(s.isler.find((i) => i.iid === 52)!, { assignees: [ahmet], updated_at: '2026-12-23T07:00:00Z' });
  await ac();
  assert.deepEqual(knownIssues(own.state).map((x) => x.link!.iid).sort(), [47, 52], 'ekip okuması öneriyi kaldırmaz');
  assert.deepEqual(kim(son('team'), 52), [[ahmet.id], [eda.id]]);
  await git.read();
  assert.deepEqual(knownIssues(own.state).map((x) => x.link!.iid), [47]);
  assert.deepEqual(own.state.tasks, alinan, 'kullanıcının aldığı görev durur');
  const benim = teamView(son('team')!, { ...HEPSI, people: 'me' }, BUGUN).issues.map((i) => i.iid);
  assert.deepEqual(benim, [47, 38, 2, 1, 56]);
});

test('yalnız başkalarının 120 işi: ekipte hepsi, önerilerde hiçbiri', async () => {
  ekibiKur(s, Array.from({ length: 120 }, (_, i) => ornekIs(i + 1, `Ekip işi ${i + 1}`, '2026-12-01', '2027-01-10', [[ahmet, osman, eda][i % 3]!])));
  const ilk = kur();
  await ilk.bagla();
  await ilk.ac();
  assert.equal(yollar('/issues?').filter((y) => y.includes('scope=all')).length, 2, 'iki sayfa');
  const dene = (t: Team, r: Records) => {
    const v = (people: 'me' | null) => teamView(t, { ...HEPSI, people }, BUGUN).issues.length;
    assert.deepEqual([v(null), v('me'), knownIssues(r.own.state).length, Object.keys(r.own.state.suggestions).length], [120, 0, 0, 0]);
  };
  dene(ilk.son('team')!, ilk.records);
  // Yeniden açılış: bilgi önbellekten gelir, kişisel okuma yine boş döner.
  const { records, kasa, klasor, saat } = ilk;
  const git: GitLabLink = new GitLabLink({ records, vault: kasa, now: () => saat.simdi }), ekip = new TeamLink({
    place: () => records.settings.gitlab, client: () => git.client(), folder: path.join(klasor, 'sistem'), now: () => saat.simdi, pause: async () => {}, load: () => undefined, save: () => {},
  });
  s.istekler = [];
  dene((await ekip.open()).team!, records);
  assert.deepEqual(s.istekler, [], 'az önce okunan bilgi için istek gitmez');
  await git.read();
  dene((await ekip.open()).team!, records);
});

test('süzgeci uygulamayan sunucu başkasının işini önerilere sokamaz', async () => {
  const { records, bagla } = kur();
  // Kişisel istek de bütün işleri döndürür.
  s.araya = (yol, yanit) => yol.includes('scope=assigned_to_me') && !!yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(s.isler.filter((i) => i.state === 'opened')));
  await bagla();
  assert.deepEqual(knownIssues(records.own.state).map((x) => x.link!.iid).sort((a, b) => a - b), [1, 47, 52]);
});

/** Kişisel istek de bütün açık işleri döndürür. `kim` 403 ise kimlik de okunamaz. */
function bozukSunucu(bicim: (i: Record<string, unknown>) => unknown = (i) => i, kim = 200) {
  const json = { 'content-type': 'application/json' };
  s.araya = (yol, yanit) => {
    if (kim === 403 && yol.endsWith('/user')) return !!yanit.writeHead(403, json).end('{"error":"insufficient_scope"}');
    return yol.includes('scope=assigned_to_me') && !!yanit.writeHead(200, json).end(JSON.stringify(s.isler.filter((i) => i.state === 'opened').map(bicim)));
  };
}

test('süzgeç de kimlik de şaşarsa yeni öneri ve kendiliğinden bağ oluşmaz, eski öneriler olduğu gibi durur', async () => {
  const { records, bagla, kasa, saat } = kur(), { own } = records;
  await bagla();
  own.run({ type: 'suggestion.skip', id: 'gl:is:ekip/isler#52' });
  // #49 Ahmet’in işi. Aynı adlı yerel görev ona bağlanmamalı.
  const gorev = own.run({ type: 'task.add', title: 'Besleme kontrolü', projectId: null }).created!, once = structuredClone(own.state);
  s.isler.push(ekipIsi(s, ornekIs(90, 'Yeni gelen', '2026-12-22', null, [deniz])));
  bozukSunucu(undefined, 403);
  // Yeniden açılış: kimlik bellekte değildir.
  const git = new GitLabLink({ records, vault: kasa, now: () => saat.simdi });
  await git.read();
  assert.deepEqual(own.state, once);
  assert.deepEqual([git.status.problem, git.status.note], [null, 'Bazı işlerin sana atandığı doğrulanamadı, önerilere eklenmedi.']);
  // Kimlik öğrenilince süzgeç bozuk olsa da doğrusu gelir ve uyarı kalkar.
  bozukSunucu();
  await git.read();
  assert.deepEqual(knownIssues(own.state).map((x) => [x.link!.iid, x.state]).sort((a, b) => Number(a[0]) - Number(b[0])), [[1, 'open'], [47, 'open'], [52, 'skipped'], [90, 'open']]);
  assert.deepEqual([own.state.tasks[gorev]!.link, git.status.note], [null, null]);
});

test('ilk bağlantıda kimlik okunamazsa süzgeci bozuk sunucudan öneri gelmez', async () => {
  bozukSunucu(undefined, 403);
  const { records, bagla, git } = kur();
  await bagla();
  assert.deepEqual([Object.keys(records.own.state.suggestions), git.status.ready, git.status.note], [[], true, 'Bazı işlerin sana atandığı doğrulanamadı, önerilere eklenmedi.']);
});

test('atananları yazmayan yanıt kanıt değildir: yeni öneri olmaz, eskisi silinmez; tek kişilik alan yeter', async () => {
  const { records, bagla, git } = kur(), { own } = records;
  await bagla();
  const once = structuredClone(own.state.suggestions);
  s.isler.push(ekipIsi(s, ornekIs(90, 'Yeni gelen', '2026-12-22', null, [deniz])), ekipIsi(s, ornekIs(91, 'Osman’ın işi', '2026-12-22', null, [osman])));
  bozukSunucu(({ assignees: _, ...i }) => i);
  await git.read();
  assert.deepEqual(own.state.suggestions, once);
  // Eski sunucu tek kişiyi `assignee` ile yazar.
  bozukSunucu(({ assignees, ...i }) => ({ ...i, assignee: (assignees as OrnekKisi[])[0] ?? null }));
  await git.read();
  assert.deepEqual([knownIssues(own.state).map((x) => x.link!.iid).sort((a, b) => a - b), git.status.note], [[1, 47, 52, 90], null]);
});

test('doğrulanamayan okumada görevin bağlı olduğu iş yine yenilenir', async () => {
  const { records, bagla, git } = kur(), { own } = records;
  await bagla();
  const gorev = own.run({ type: 'suggestion.take', id: 'gl:is:ekip/isler#1' }).created!;
  Object.assign(s.isler.find((i) => i.iid === 1)!, { due_date: '2027-01-15' });
  bozukSunucu(({ assignees: _, ...i }) => i);
  s.istekler = [];
  await git.read();
  assert.equal(own.state.tasks[gorev]!.due, '2027-01-15');
  assert.ok(!s.istekler.some((x) => x.yol.includes('iids')), 'listede gelen iş ikinci kez istenmez');
});

test('bütün sayfalar okunur: işler, üyeler ve yorumlar', async () => {
  ekibiKur(s, Array.from({ length: 230 }, (_, i) => ornekIs(i + 1, `İş ${i + 1}`, '2026-12-01', null, [])));
  s.uyeler = Array.from({ length: 140 }, (_, i): OrnekKisi => ({ id: 200 + i, username: `kisi${i}`, name: `Kişi ${i}`, avatar_url: null })).concat(deniz);
  s.yorumlar = { 5: Array.from({ length: 150 }, (_, i) => ({ id: i + 1, system: i % 2 === 0, body: i === 149 ? '@kisi139 bakar mısın' : 'not' })) };
  s.isler[4]!.user_notes_count = 75;
  const { bagla, ac, son } = kur();
  await bagla();
  await ac();
  const t = son('team')!;
  assert.deepEqual([t.issues.length, t.people.length, t.people[0]!.id, kim(t, 5)], [230, 141, deniz.id, [[], [339]]]);
});

test('sayfa bilgisi gelmeyen sunucuda dolu sayfanın ardına da bakılır', async () => {
  const isler = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, iid: i + 1, title: 'x', state: 'opened' })), json = { 'content-type': 'application/json' };
  s.araya = (yol, yanit) => yol.includes('/issues?') && !!yanit.writeHead(200, json).end(JSON.stringify(/[?&]page=1(&|$)/.test(yol) ? isler : [{ id: 500, iid: 500, title: 'son', state: 'opened' }]));
  assert.equal((await new GitLab({ url: s.url, token: ANAHTAR }).team('ekip/isler')).issues.length, 101);
});

test('yinelenen ya da yarıda kesilen liste tamammış gibi gösterilmez', async () => {
  const { bagla, ac, ekip, son, records, saat, haberler } = kur();
  ekibiKur(s, Array.from({ length: 150 }, (_, i) => ornekIs(i + 1, `İş ${i + 1}`, '2026-12-01', '2027-01-01', [i ? ahmet : deniz])));
  await bagla();
  const json = { 'content-type': 'application/json' }, once = kisisel(records);
  // Hep aynı sayfa gelir.
  s.araya = (yol, yanit) => yol.includes('scope=all') && !!yanit.writeHead(200, { ...json, 'x-next-page': String(Number(new URL(yol, s.url).searchParams.get('page')) + 1) }).end(JSON.stringify(s.isler.slice(0, 100)));
  await ac();
  assert.deepEqual([son('team'), ekip.status.problem, ekip.status.reading], [null, 'GitLab listenin tamamını göndermedi.', null]);
  assert.ok(yollar('scope=all').length <= 2, 'aynı sayfa sonsuza kadar istenmez');
  s.araya = null;
  await ekip.read(true);
  assert.equal(son('team')!.issues.length, 150);
  // İkinci sayfa yarıda kopar.
  saat.simdi += 10 * 60_000;
  haberler.length = 0;
  s.araya = (yol, yanit) => {
    if (!/scope=all.*[?&]page=2/.test(yol)) return false;
    yanit.writeHead(200, { ...json, 'content-length': '5000' }).write('[{"id":101,"iid":101,');
    setTimeout(() => yanit.destroy(), 20);
    return true;
  };
  await ekip.read();
  assert.deepEqual([ekip.status.problem, haberler.some((x) => 'team' in x)], ['GitLab’a ulaşılamadı.', false], 'eldeki bilgi olduğu gibi durur');
  const { team } = await ekip.open();
  assert.deepEqual([team!.issues.length, team!.at], [150, an(BUGUN, '09:50')], 'son başarılı okumanın saati değişmez');
  assert.deepEqual(kisisel(records), once, 'yarım ekip okuması önerileri değiştirmez');
});

test('üye listesi görünmüyorsa atananlar bilinir ve eksik olduğu söylenir', async () => {
  s.uyeler = null;
  const { bagla, ac, son } = kur();
  await bagla();
  await ac();
  const t = son('team')!;
  assert.deepEqual([t.gaps, t.people.map((p) => p.username), t.issues.length], [{ members: true, notes: 0 }, ['deniz', 'ahmet', 'osman', 'eda'], 12]);
});

test('engellenmiş hesap ve proje robotu ekipte görünmez, ona atanmış iş varsa görünür', async () => {
  s.uyeler = [...uyeler, { id: 300, username: 'eski', name: 'Eski Kişi', avatar_url: null, state: 'blocked' }, { id: 301, username: 'project_7_bot_ab12', name: 'robot', avatar_url: null, state: 'active' }];
  const { bagla, ac, ekip, son } = kur();
  await bagla();
  await ac();
  assert.deepEqual(son('team')!.people.map((p) => p.id), [101, 102, 103, 104]);
  s.isler.push(ekipIsi(s, ornekIs(90, 'Devir', '2026-12-20', '2026-12-30', [s.uyeler[4]!])));
  await ekip.read(true);
  assert.deepEqual(son('team')!.people.map((p) => p.id), [101, 102, 103, 104, 300]);
});

test('kimlik doğrulanamazsa kimse “ben” sayılmaz', async () => {
  s.hesaplar = { [ANAHTAR]: null };
  const { bagla, ac, son } = kur();
  await bagla();
  await ac();
  const t = son('team')!;
  assert.deepEqual([t.me, t.issues.length, teamView(t, { ...HEPSI, people: 'me' }, BUGUN).issues.length], [null, 12, 0]);
});

test('eski sunucunun tek kişilik atama alanı da okunur', async () => {
  const { assignees: _, ...eski } = ekipIsi(s, ornekIs(5, 'Eski biçim', '2026-12-20', '2026-12-30', []));
  s.isler = [{ ...eski, assignee: osman }];
  const { issues } = await new GitLab({ url: s.url, token: ANAHTAR }).team('ekip/isler');
  assert.deepEqual(issues.map((i) => i.assignees.map((p) => p.id)), [[osman.id]]);
});

// Yorumlar

/** Her işin bir yorumu olur. */
function yorumlat() {
  s.yorumlar = Object.fromEntries(s.isler.map((i) => [i.iid as number, [{ id: i.iid as number, system: false, body: i.iid === 71 ? '@deniz bakar mısın' : 'not' }]]));
  for (const i of s.isler) i.user_notes_count = 1;
}
test('yorumlar tek tek okunur, değişmeyen iş yeniden okunmaz', async () => {
  yorumlat();
  s.yorumlar[38]![0]!.body = '@yeni sana bırakıyorum';
  const { bagla, ac, ekip, son, saat, araliklar } = kur();
  await bagla();
  Object.assign(s, { enCok: 0, gecikme: 5 });
  await ac();
  s.gecikme = 0;
  assert.deepEqual([yollar('/notes').length, kim(son('team'), 71), son('team')!.gaps.notes], [12, [[eda.id], [deniz.id]], 0]);
  assert.deepEqual([s.enCok, araliklar.length, new Set(araliklar)], [1, 13, new Set([LIMITS.pause])], 'istekler üst üste binmez, her birinden önce durulur');
  s.istekler = [];
  await ekip.read(true);
  assert.deepEqual(yollar('/notes'), []);
  // Yalnız değişen iş yeniden okunur, silinen etiket de kalkar.
  s.yorumlar[71] = [{ id: 71, system: false, body: 'gerek kalmadı' }];
  s.isler.find((i) => i.iid === 71)!.updated_at = '2026-12-23T07:30:00Z';
  await ekip.read(true);
  assert.deepEqual([yollar('/notes').map((y) => /issues\/(\d+)/.exec(y)![1]), kim(son('team'), 71)], [['71'], [[eda.id], []]]);
  // Ekibe katılanın adı eski yorumlarda da bulunur, yorumlar yeniden istenmez.
  s.istekler = [];
  s.uyeler = [...uyeler, { id: 400, username: 'yeni', name: 'Yeni Kişi', avatar_url: null }];
  saat.simdi += GUN;
  await ekip.read(true);
  assert.deepEqual([yollar('/notes'), yollar('/members').length, kim(son('team'), 38)], [[], 1, [[], [deniz.id, 400]]]);
});

/** Ekip okumasının istekleri: tam liste, yalnız değişenler, üyeler ve yorumlar. */
const okumalar = () => [yollar('state=opened&scope=all').length, yollar('updated_after=').filter((y) => y.includes('/issues?')).length, yollar('/members').length, yollar('/notes').length];
const degis = (iid: number, ek: Record<string, unknown>, an = '2026-12-23T08:00:00Z') => Object.assign(s.isler.find((i) => i.iid === iid)!, { updated_at: an, ...ek });

test('ilk okumadan sonra yalnız değişenler istenir: kapanan, tamamlanan, yeni açılan ve atanan iş', async () => {
  yorumlat();
  const { bagla, ac, ekip, son } = kur();
  await bagla();
  s.istekler = [];
  await ac();
  assert.deepEqual(okumalar(), [1, 0, 1, 12]);
  const oku = async () => { s.istekler = []; await ekip.read(true); return okumalar(); };
  assert.deepEqual([await oku(), s.istekler.length, yollar('/milestones').length], [[0, 1, 0, 0], 2, 1], 'bir şey değişmediyse bir işler, bir milestone’lar için istek');
  const sinir = new URL(yollar('updated_after=')[0]!.replaceAll('+', '%2B'), s.url).searchParams.get('updated_after')!;
  const enYeni = Math.max(...s.isler.filter((i) => i.state === 'opened').map((i) => Date.parse(i.updated_at as string)));
  assert.equal(Date.parse(sinir), enYeni - LIMITS.overlap, 'sınır sunucunun saatine göredir');
  degis(38, { state: 'closed' });
  degis(42, { description: 'Tamamlanan Kısım: 100' });
  degis(47, { title: 'Yeni ad', due_date: '2027-02-01' });
  s.isler.push({ ...ekipIsi(s, ornekIs(300, 'Yeni iş', BUGUN, null, [{ id: 555, username: 'disaridan', name: 'Dış Kişi', avatar_url: null }], '@eda')), updated_at: '2026-12-23T08:00:00Z' });
  assert.deepEqual(await oku(), [0, 1, 0, 1], 'değişen açık işlerden yorumu olan okunur');
  const t = son('team')!;
  assert.deepEqual(nolar(t), [1, 2, 47, 49, 52, 56, 61, 67, 71, 75, 300]);
  assert.deepEqual([t.issues.find((i) => i.iid === 47)!.title, t.issues.find((i) => i.iid === 47)!.due, kim(t, 300), t.people.some((p) => p.id === 555)], ['Yeni ad', '2027-02-01', [[555], [eda.id]], true]);
  assert.deepEqual(ekip.peek().finished.filter((i) => [38, 42].includes(i.iid)).map((i) => [i.iid, i.done]), [[42, 'finished'], [38, 'closed']]);
  // Yeniden açılan iş geri gelir.
  degis(38, { state: 'opened' }, '2026-12-23T09:00:00Z');
  await oku();
  assert.deepEqual([nolar(son('team')).includes(38), ekip.peek().finished.some((i) => i.iid === 38)], [true, false]);
});

test('milestone’un günü değişince iş değişmiş sayılmasa da tarihi yenilenir; işin kendi günü ve bilinen tarih korunur', async () => {
  const tas = (id: number, due_date: string | null) => ({ id, title: 'Sürüm 2.4', due_date });
  ekibiKur(s, [ornekIs(428, 'Batarya testi', '2026-12-01', null, [deniz], null, { milestone: tas(9, '2026-12-30') }), ornekIs(429, 'Kendi günü var', '2026-12-01', '2026-12-28', [deniz], null, { milestone: tas(9, '2026-12-30') })]);
  // En son değişen iş başkasıdır, bu ikisi yeniden okunmaz.
  s.isler.push({ ...ekipIsi(s, ornekIs(430, 'Sonradan değişen', '2026-12-01', null, [eda])), updated_at: '2026-12-23T07:00:00Z' });
  const { bagla, ac, ekip, son } = kur(), gunler = () => son('team')!.issues.filter((i) => i.iid !== 430).map((i) => i.due);
  await bagla();
  await ac();
  assert.deepEqual(gunler(), ['2026-12-30', '2026-12-28']);
  s.taslar = [{ id: 9, due_date: '2027-01-08', updated_at: '2026-12-23T08:00:00Z' }];
  await ekip.read(true);
  assert.deepEqual(gunler(), ['2027-01-08', '2026-12-28']);
  s.taslar = null;
  await ekip.read(true);
  assert.deepEqual([gunler(), ekip.status.problem], [['2027-01-08', '2026-12-28'], null], 'liste görülemiyorsa bilinen tarih durur');
  s.taslar = [{ id: 9, due_date: null, updated_at: '2026-12-23T09:00:00Z' }];
  await ekip.read(true);
  assert.deepEqual(gunler(), [null, '2026-12-28']);
  // Kendi günü olmayan ve milestone’a bağlı iş kalmayınca fazladan istek de gitmez.
  degis(428, { milestone: null });
  await ekip.read(true);
  s.istekler = [];
  await ekip.read(true);
  assert.deepEqual([s.istekler.length, yollar('/milestones').length], [1, 0]);
});

test('program yeniden açılınca saklanan liste sürer, tam okuma yapılmaz', async () => {
  yorumlat();
  const ilk = kur();
  await ilk.bagla();
  await ilk.ac();
  const ac = () => new TeamLink({ place: () => ilk.records.settings.gitlab, client: () => ilk.git.client(), folder: path.join(ilk.klasor, 'sistem'), now: () => ilk.saat.simdi, pause: async () => {}, load: () => undefined, save: () => {} });
  const ikinci = ac();
  degis(38, { state: 'closed' });
  s.istekler = [];
  ilk.saat.simdi += 20 * 60_000;
  await ikinci.open(false);
  await ikinci.read();
  assert.deepEqual([okumalar(), nolar(ikinci.peek().team).includes(38), kim(ikinci.peek().team, 71)], [[0, 1, 0, 0], false, [[eda.id], [deniz.id]]]);
  // Güncelleme önbelleği siler, yorumlarda yazan adlar kalır: liste yeniden okunur, yorumlar okunmaz.
  sweep(path.join(ilk.klasor, 'sistem'));
  const yeni = ac();
  assert.equal(yeni.peek().team, null);
  s.istekler = [];
  await yeni.read();
  assert.deepEqual([okumalar(), kim(yeni.peek().team, 71)], [[1, 0, 1, 0], [[eda.id], [deniz.id]]]);
  // Bozuk dosya yok sayılır.
  for (const ad of ['ekip.json', 'ekip-yorumlari.json']) fs.writeFileSync(path.join(ilk.klasor, 'sistem', ad), '{"version":2,"url":');
  s.istekler = [];
  await ac().read();
  assert.deepEqual(okumalar(), [1, 0, 1, 11]);
});

test('tam okuma gecedir: program açıksa pencere gizliyken de, yavaş yavaş ve gecede bir kez', async () => {
  const { bagla, ac, ekip, saat, son, araliklar } = kur();
  await bagla();
  await ac();
  // Silinen iş değişenler arasında gelmez, tam okumada düşer.
  s.isler.splice(s.isler.findIndex((i) => i.iid === 38), 1);
  const bak = async (gun: string, saati: string, gorunur: boolean) => { saat.simdi = an(gun, saati); s.istekler = []; araliklar.length = 0; await ekip.tick(gorunur); if (ekip.peek().listing) await ekip.read(); return okumalar().slice(0, 3); };
  const YARIN = addDays(BUGUN, 1);
  assert.deepEqual([await bak(BUGUN, '18:00', true), nolar(son('team')).includes(38)], [[0, 1, 0], true]);
  assert.deepEqual([await bak(BUGUN, '23:00', false), await bak(YARIN, '03:59', false)], [[0, 0, 0], [0, 0, 0]], 'pencere gizliyken başka saatte istek gitmez');
  assert.deepEqual([await bak(YARIN, '04:10', false), new Set(araliklar), nolar(son('team')).includes(38)], [[1, 0, 1], new Set([LIMITS.nightPause]), false]);
  assert.deepEqual([await bak(YARIN, '04:40', false), await bak(YARIN, '05:59', false), await bak(YARIN, '09:00', true), await bak(YARIN, '20:00', true)], [[0, 0, 0], [0, 0, 0], [0, 1, 0], [0, 1, 0]], 'o gün bir daha yapılmaz');
});

test('gece kapalıysa tam okuma gündüze kalır; sabah erken ve gece geç saatte yapılmaz', async () => {
  const { bagla, ac, ekip, saat, araliklar } = kur();
  await bagla();
  await ac();
  const bak = async (gun: string, saati: string) => { saat.simdi = an(gun, saati); s.istekler = []; araliklar.length = 0; await ekip.tick(); if (ekip.peek().listing) await ekip.read(); return okumalar().slice(0, 3); };
  const YARIN = addDays(BUGUN, 1), OBUR = addDays(BUGUN, 2);
  assert.deepEqual([await bak(YARIN, '07:30'), await bak(YARIN, '09:00')], [[0, 1, 0], [0, 1, 0]], 'üstünden bir gün geçmedi');
  assert.deepEqual([await bak(YARIN, '10:00'), new Set(araliklar)], [[1, 0, 1], new Set([LIMITS.pause])]);
  assert.deepEqual([await bak(OBUR, '02:00'), await bak(addDays(BUGUN, 3), '07:59'), await bak(addDays(BUGUN, 3), '21:00'), await bak(addDays(BUGUN, 4), '08:00')], [[0, 1, 0], [0, 1, 0], [0, 1, 0], [1, 0, 1]]);
});

test('bin işlik projede bir iş gününün istekleri', async () => {
  s.isler = Array.from({ length: 1000 }, (_, i) => ({ ...ekipIsi(s, ornekIs(i + 1, `İş ${i + 1}`, '2026-12-01', null, [])), user_notes_count: 0, updated_at: new Date(Date.parse('2026-12-01T08:00:00Z') + i * 20 * 60_000).toISOString() }));
  const { bagla, ac, ekip, saat } = kur();
  await bagla();
  s.istekler = [];
  await ac();
  assert.deepEqual([okumalar(), s.istekler.length], [[10, 0, 1, 0], 11], 'ilk okuma');
  saat.simdi = an(addDays(BUGUN, 1), '04:00');
  await ekip.tick(false);
  await ekip.read();
  s.istekler = [];
  // Pencere 08.00 – 18.00 arasında açık, saatte bir iş değişiyor ve ona yorum yazılıyor.
  for (let dk = 0; dk < 600; dk++) {
    saat.simdi = an(addDays(BUGUN, 1), '08:00') + dk * 60_000;
    if (dk % 60 === 30) degis(dk / 30 | 0 || 1, { user_notes_count: 1 }, new Date(saat.simdi).toISOString());
    await ekip.tick();
    if (ekip.peek().listing) await ekip.read();
  }
  assert.deepEqual([okumalar(), s.istekler.length], [[0, 40, 0, 10], 50], 'her seferinde listenin tamamı istenseydi 450 olurdu');
});

test('uzun yorum taraması sürerken liste yine yenilenir, taranan yarıda kalınca kaldığı yerden sürer', async () => {
  yorumlat();
  const { bagla, ekip, son, saat } = kur();
  await bagla();
  let kez = 0;
  s.istekler = [];
  s.araya = (yol) => {
    if (yol.includes('/notes') && ++kez === 3) { degis(38, { state: 'closed' }); void ekip.read(true); }
    if (kez === 6) { kez++; degis(42, { state: 'closed' }); saat.simdi += 15 * 60_000; }
    return false;
  };
  await ekip.open();
  await ekip.read();
  assert.deepEqual([okumalar().slice(0, 3), nolar(son('team')).filter((n) => [38, 42].includes(n)), son('team')!.gaps.notes], [[1, 2, 1], [], 0]);
});

test('temel liste yorumları beklemez, tarama sürerken eksik sayısı yazar', async () => {
  yorumlat();
  const { bagla, ekip, haberler } = kur();
  await bagla();
  await ekip.open();
  await ekip.read();
  const ilk = haberler.find((x) => x.team)!;
  assert.deepEqual([ilk.status.reading, ilk.team!.issues.length, ilk.team!.gaps.notes], ['notes', 12, 12]);
  assert.deepEqual([haberler.at(-1)!.status.reading, haberler.findLast((x) => x.team)!.team!.gaps.notes], [null, 0]);
});

test('okunamayan yorum boş sayılmaz, sonra yeniden denenir', async () => {
  yorumlat();
  const { bagla, ac, ekip, son } = kur();
  await bagla();
  s.araya = (yol, yanit) => /issues\/(71|52)\/notes/.test(yol) && !!yanit.writeHead(500).end();
  await ac();
  assert.deepEqual([son('team')!.gaps.notes, ekip.status.problem, kim(son('team'), 71)], [2, null, [[eda.id], []]]);
  s.araya = null;
  s.istekler = [];
  await ekip.read(true);
  assert.deepEqual([yollar('/notes').length, son('team')!.gaps.notes, kim(son('team'), 71)], [2, 0, [[eda.id], [deniz.id]]]);
});

test('sunucu bekletirse yorum taraması durur, dediği kadar beklenir', async () => {
  yorumlat();
  const { bagla, ac, ekip, son, saat } = kur();
  await bagla();
  let izin = 3;
  s.araya = (yol, yanit) => yol.includes('/notes') && izin-- <= 0 && !!yanit.writeHead(429, { 'retry-after': '600' }).end();
  s.istekler = [];
  await ac();
  assert.ok(yollar('/notes').length <= 7, 'kalanlar için istek yağdırılmaz');
  assert.equal(son('team')!.gaps.notes, 9);
  s.araya = null;
  s.istekler = [];
  await ekip.read(true);
  assert.deepEqual(s.istekler, [], 'elle yenilemek de beklemeyi aşmaz');
  saat.simdi += 11 * 60_000;
  await ekip.read();
  assert.deepEqual([yollar('/notes').length, son('team')!.gaps.notes], [9, 0]);
});

// Yenileme, kesinti ve izin

test('açık ekranda beş dakikada bir okunur, aynı anda tek okuma yapılır', async () => {
  const { bagla, ac, ekip, saat } = kur();
  await bagla();
  s.istekler = [];
  await Promise.all([ac(), ekip.open(), ekip.read(true), ekip.read()]);
  assert.equal(yollar('scope=all').length, 1);
  const say = async (dakika: number, is: () => Promise<unknown>) => { s.istekler = []; saat.simdi += dakika * 60_000; await is(); return yollar('scope=all').length; };
  assert.deepEqual([await say(1, () => ekip.read()), await say(3, () => ekip.read()), await say(1, () => ekip.read())], [0, 0, 1]);
  assert.deepEqual([await say(0, ac), await say(2, ac)], [0, 1], 'sekmeye dönünce bir dakikadan eski bilgi yenilenir');
  assert.equal(await say(0, () => ekip.read(true)), 1);
});

test('GitLab sekmesi hiç açılmasa da Planım ile Takvim için okunur: on beş dakikada bir, okunamazsa beş dakika sonra', async () => {
  const { bagla, ekip, saat, son, records } = kur();
  await bagla();
  /** Vakti geldiyse okuma başlar. Başladı mı, bitmesi de beklenir. */
  const dene = async (dakika: number, is = () => ekip.tick() as Promise<unknown>) => { saat.simdi += dakika * 60_000; await is(); const basladi = !!ekip.peek().listing; if (basladi) await ekip.read(); return basladi; };
  const once = kisisel(records);
  assert.deepEqual([await dene(0), nolar(son('team')).length], [true, 12]);
  assert.deepEqual([await dene(6), await dene(8), await dene(0, () => ekip.open(false)), await dene(1)], [false, false, false, true], 'sekmenin beş dakikası burada geçmez');
  assert.equal(await dene(2, () => ekip.open(false)), false, 'pencere yeniden kurulunca iki dakikalık bilgi yeter');
  s.araya = (_, yanit) => !!yanit.writeHead(503).end();
  assert.deepEqual([await dene(15), await dene(1), await dene(3), await dene(1)], [true, false, false, true]);
  assert.deepEqual([ekip.status.problem, nolar(son('team')).length], ['GitLab yanıt vermiyor (503).', 12], 'eldeki bilgi durur');
  assert.deepEqual(kisisel(records), once, 'kayıtlara ve önerilere bir şey geçmedi');
});

test('bağlantı yoksa arka planda da istek gitmez', async () => {
  const { ekip } = kur();
  s.istekler = [];
  await ekip.tick();
  assert.deepEqual([(await ekip.open(false)).status, s.istekler.length], [{ ready: false, reading: null, problem: null, denied: false }, 0]);
});

test('büyük projede yenileme seyrekleşir', async () => {
  yorumlat();
  s.isler = Array.from({ length: 200 }, (_, i) => ({ ...ekipIsi(s, ornekIs(i + 1, `İş ${i + 1}`, '2026-12-01', null, [])), user_notes_count: 1 }));
  const { bagla, ac, ekip, saat } = kur();
  await bagla();
  await ac();
  const oku = async (dakika: number) => { s.istekler = []; saat.simdi += dakika * 60_000; await ekip.read(); return s.istekler.length > 0; };
  assert.deepEqual([await oku(6), await oku(5)], [false, true]);
});

test('kesintide son bilgi saatiyle durur, yeniden açılınca da görünür', async () => {
  const { bagla, ac, ekip, records, kasa, klasor, saat, haberler } = kur();
  await bagla();
  await ac();
  haberler.length = 0;
  saat.simdi += 10 * 60_000;
  s.araya = (_, yanit) => !!yanit.writeHead(503).end();
  await ekip.read();
  assert.deepEqual([ekip.status.problem, ekip.status.denied, haberler.some((x) => 'team' in x)], ['GitLab yanıt vermiyor (503).', false, false]);
  const git: GitLabLink = new GitLabLink({ records, vault: kasa, now: () => saat.simdi });
  const yeni = new TeamLink({ place: () => records.settings.gitlab, client: () => git.client(), folder: path.join(klasor, 'sistem'), now: () => saat.simdi, pause: async () => {}, load: () => undefined, save: () => {} });
  const { team, status } = await yeni.open();
  assert.deepEqual([nolar(team).length, team!.at, kim(team, 56), status.reading], [12, an(BUGUN, '09:50'), [[eda.id], [deniz.id]], 'issues']);
  await yeni.read();
  assert.equal(yeni.status.problem, 'GitLab yanıt vermiyor (503).');
  assert.equal((await yeni.open()).team!.issues.length, 12);
});

test('izin kalkınca eldeki bilgi ve önbellek silinir', async () => {
  for (const kod of [401, 403, 404]) {
    ekibiKur(s);
    const { bagla, ac, ekip, son, klasor } = kur();
    await bagla();
    await ac();
    assert.ok(fs.existsSync(path.join(klasor, 'sistem/ekip.json')));
    s.araya = (yol, yanit) => yol.includes('scope=all') && !!yanit.writeHead(kod).end();
    await ekip.read(true);
    assert.deepEqual([son('team'), ekip.status.denied, fs.readdirSync(path.join(klasor, 'sistem'))], [null, true, []], String(kod));
    assert.ok(ekip.status.problem);
    s.araya = null;
    await ekip.read(true);
    assert.deepEqual([son('team')!.issues.length, ekip.status.denied, ekip.status.problem], [12, false, null]);
  }
});

test('bağlantı kesilince bilgi, önbellek ve süren okumanın yanıtı gider', async () => {
  const { bagla, ac, ekip, git, son, klasor, haberler } = kur();
  await bagla();
  await ac();
  const okuma = ekip.read(true);
  await bekle(1);
  await git.leave();
  await okuma;
  assert.deepEqual([son('team'), ekip.status.ready, fs.readdirSync(path.join(klasor, 'sistem'))], [null, false, []]);
  assert.equal(haberler.at(-1)!.team, null, 'geciken yanıt ekrana dönmez');
  s.istekler = [];
  assert.deepEqual(await ekip.open(), { status: { ready: false, reading: null, problem: null, denied: false }, team: null, faces: {}, choice: START_CHOICE });
  assert.deepEqual(s.istekler, []);
});

test('hesap değişince eskisinin bilgisi, önerisi ve geç gelen yanıtı yeni hesaba geçmez', async () => {
  s.hesaplar = { [ANAHTAR]: deniz, 'glpat-ahmet': ahmet };
  // 47 numaralı iş iki hesaba da atanmış: Deniz’in geçtiği öneri Ahmet için geçilmiş sayılmaz.
  s.isler.find((i) => i.iid === 47)!.assignees = [deniz, ahmet];
  const { bagla, ac, ekip, git, son, records, haberler } = kur();
  await bagla();
  await ac();
  records.own.run({ type: 'suggestion.skip', id: 'gl:is:ekip/isler#47' });
  assert.equal(son('team')!.me, deniz.id);
  let bitir = () => {};
  const beklesin = new Promise<void>((r) => (bitir = r)), gecikti: string[] = [], devralinan: number[] = [];
  s.araya = (yol, yanit) => {
    // Eski anahtarın son istekleri, yeni hesaba geçildikten sonra yanıtlanır.
    const son = s.istekler.at(-1)!;
    if (son.anahtar !== ANAHTAR && yol.includes('scope=assigned_to_me')) devralinan.push(Object.keys(records.own.state.suggestions).length);
    if (son.anahtar !== ANAHTAR || !/scope=(all|assigned_to_me)/.test(yol)) return false;
    gecikti.push(yol);
    void beklesin.then(() => yanit.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(s.isler.filter((i) => i.state === 'opened'))));
    return true;
  };
  const eski = [ekip.read(true), git.read()];
  let sifir = -1, gecis: Promise<unknown>;
  try {
    await gelene(() => gecikti.length === 2, 'eski hesabın iki isteği sunucuya gelmedi');
    const once = haberler.length;
    gecis = bagla('glpat-ahmet');
    await gelene(() => (sifir = haberler.findIndex((x, i) => i >= once && x.team === null)) >= 0, 'eski hesabın ekibi ekrandan kalkmadı');
  } finally {
    // Deneme düşse de tutulan yanıtlar verilir.
    bitir();
  }
  await Promise.all([...eski, gecis]);
  assert.deepEqual(devralinan, [0], 'yeni hesabın okuması başlarken eskisinden öneri kalmamıştır');
  assert.deepEqual(Object.values(records.own.state.suggestions).map((x) => [x.id, x.state]).sort(), [['gl:is:ekip/isler#47', 'open'], ['gl:is:ekip/isler#49', 'open']], 'yalnız Ahmet’e atanan işler önerilir');
  assert.ok(sifir > 0 && haberler.slice(sifir).every((x) => !x.team), 'eski hesabın geciken ekibi ekrana gelmez');
  assert.equal((await ac()).team, null, 'önbellekten de gelmez');
  const t = son('team')!;
  assert.deepEqual([t.me, t.people[0]!.username, t.key.endsWith('#102')], [ahmet.id, 'ahmet', true]);
});

test('proje değişince önceki projenin önbelleği görünmez', async () => {
  const { bagla, ac, ekip, son } = kur();
  await bagla();
  await ac();
  s.isler.push({ ...ekipIsi(s, ornekIs(47, 'Başka projenin işi', '2026-12-20', '2026-12-30', [deniz])), project_id: 8 });
  await bagla('', 'gomulu/ecu');
  const ilk = await ekip.open();
  assert.equal(ilk.team, null);
  await ekip.read();
  assert.deepEqual([son('team')!.project, son('team')!.issues.map((i) => i.title)], ['gomulu/ecu', ['Başka projenin işi']]);
});

test('ekranın seçimleri sunucu, proje ve hesap başına saklanır', async () => {
  const { bagla, ac, ekip, son, records } = kur();
  await bagla();
  await ac();
  const secim = { ...START_CHOICE, view: 'list' as const, people: [ahmet.id], days: 56 }, { key } = son('team')!;
  ekip.keep('baska', secim);
  assert.equal(records.own.getMeta('team'), undefined, 'başka ekibin seçimi yazılmaz');
  ekip.keep(key, secim);
  assert.deepEqual((await ekip.open()).choice, secim);
  await bagla('', 'gomulu/ecu');
  await ac();
  assert.deepEqual(son('choice'), START_CHOICE);
  await bagla('', 'ekip/isler');
  await ac();
  assert.deepEqual(son('choice'), secim);
  assert.equal(records.own.history().length, 0, 'seçimler geçmişe yazılmaz');
});

// Fotoğraflar

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const foto = (id: number, ad = 'avatar.png') => `/uploads/-/system/user/avatar/${id}/${ad}`;

test('fotoğraf yalnız bağlı sunucudan, anahtarsız istenir ve bir hafta saklanır', async () => {
  const dis = await sahteGitLab();
  try {
    s.fotograflar = { [foto(101)]: { tur: 'image/png', veri: PNG } };
    dis.fotograflar = { [foto(103)]: { tur: 'image/png', veri: PNG }, '/avatar/eda': { tur: 'image/png', veri: PNG } };
    s.uyeler = [{ ...deniz, avatar_url: `${s.url}${foto(101)}` }, { ...ahmet, avatar_url: foto(102) }, { ...osman, avatar_url: `${dis.url}${foto(103)}` }, { ...eda, avatar_url: `${dis.url}/avatar/eda?s=80&d=identicon` }];
    s.hesaplar = { [ANAHTAR]: s.uyeler[0]! };
    const { bagla, ac, ekip, son, saat, klasor } = kur();
    await bagla();
    s.istekler = [];
    await ac();
    assert.deepEqual(son('faces'), { 101: `data:image/png;base64,${PNG.toString('base64')}` });
    assert.deepEqual(dis.istekler, [], 'dış adrese istek gitmez');
    const istenen = s.istekler.filter((x) => x.yol.startsWith('/uploads'));
    assert.deepEqual(istenen.map((x) => [x.yol.split('?')[0], x.anahtar]), [[foto(101), undefined], [foto(102), undefined], [foto(103), undefined]], 'yol hep bağlı sunucuda aranır');
    s.istekler = [];
    saat.simdi += 6 * 86_400_000;
    await ekip.read(true);
    assert.deepEqual(yollar('/uploads'), []);
    assert.equal(Object.keys((await ekip.open()).faces).length, 1);
    saat.simdi += 2 * 86_400_000;
    await ekip.read(true);
    assert.equal(yollar('/uploads').length, 3, 'aynı adla değişen fotoğraf da yenilenir');
    assert.ok(fs.existsSync(path.join(klasor, 'sistem/ekip-fotograflari.json')));
  } finally {
    await dis.kapat();
  }
});

test('resim olmayan, türü uyuşmayan, büyük ya da yönlendirilen fotoğraf alınmaz', async () => {
  const git = new GitLab({ url: s.url, token: ANAHTAR }), al = (ad: string) => git.picture(`${s.url}${foto(1, ad)}`);
  const koy = (ad: string, tur: string, veri: Buffer) => (s.fotograflar[foto(1, ad)] = { tur, veri });
  koy('iyi.jpg', 'image/jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]));
  koy('iyi.webp', 'image/webp', Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 10, 13, 0]), Buffer.from('WEBPVP8 ')]));
  koy('yalan.png', 'image/png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'));
  koy('cizim.svg', 'image/svg+xml', Buffer.from('<svg/>'));
  koy('sayfa.png', 'text/html', PNG);
  koy('buyuk.png', 'image/png', Buffer.concat([PNG, Buffer.alloc(300 * 1024)]));
  assert.match((await al('iyi.jpg'))!, /^data:image\/jpeg;base64,/);
  assert.match((await al('iyi.webp'))!, /^data:image\/webp;base64,/);
  for (const ad of ['yalan.png', 'cizim.svg', 'sayfa.png', 'buyuk.png', 'yok.png']) assert.equal(await al(ad), null, ad);
  const oteki = await sahteGitLab();
  try {
    s.araya = (yol, yanit) => !!yanit.writeHead(302, { location: oteki.url + yol }).end();
    assert.equal(await al('iyi.jpg'), null);
    assert.deepEqual(oteki.istekler, []);
  } finally {
    await oteki.kapat();
  }
  for (const adres of ['', 'https://www.gravatar.com/avatar/x?s=80', `${s.url}/api/v4/user`, `${s.url}/ekip/isler/uploads/abc/resim.png`, 'data:image/png;base64,AAAA']) assert.equal(await git.picture(adres), null, adres);
});
