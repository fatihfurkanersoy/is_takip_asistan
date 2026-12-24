import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absorb, type RawIssue } from '../../src/core/gitlab.ts';
import { applyChanges, emptyState, type State } from '../../src/core/model.ts';
import { buildPool, type FullPool, type Sources } from '../../src/core/pool.ts';
import { isActive, namesOf, roster, toTeamIssue, type RawPerson, type RawTeamIssue, type Team } from '../../src/core/team.ts';
import { ahmet, BUGUN, deniz, uyeler, type OrnekIs, type OrnekKisi } from '../ekip-ornek.ts';
import { oneriIsleri } from '../oneri-ornek.ts';
import { an, baglam, projeId, yap } from './yardim.ts';

const EV = { url: 'https://git.test', project: 'ekip/isler' }, OGLE = an(BUGUN, '12:00'), DK = 60_000;
const kisi = ({ id, username, name }: OrnekKisi): RawPerson => ({ id, username, name, avatar: null });
const ham = (i: OrnekIs): RawTeamIssue => ({
  iid: i.iid, title: i.title, description: i.description, state: i.state, labels: i.labels ?? [], created_at: i.created_at, updated_at: i.updated_at, due_date: i.due_date, assignees: i.assignees.map(kisi), notes: null,
});
/** Kişisel okumanın gördüğü: bana atanmış açık işler. */
const benim = (isler: OrnekIs[]) => isler.filter((i) => i.state === 'opened' && i.assignees.some((p) => p.id === deniz.id)) as unknown as RawIssue[];
function ekip(at: number, isler = oneriIsleri()): Team {
  const raw = { me: kisi(deniz), members: uyeler.map(kisi), issues: isler.map(ham) }, people = roster(raw), names = namesOf(people);
  return { key: 'k', project: 'ekip/isler', me: deniz.id, at, gaps: { members: false, notes: 0 }, people, issues: raw.issues.filter(isActive).map((i) => toTeamIssue(i, `https://git.test/ekip/isler/-/issues/${i.iid}`, names)) };
}
const projeli = yap(emptyState(), { type: 'project.add', name: 'KTR', color: '#ff7b61', icon: 'chip' }).state;
const oku = (s: State, issues: RawIssue[], linked: RawIssue[] = []) => applyChanges(s, absorb(s, { server: EV.url, project: EV.project, issues, linked, unsure: [], merges: [], pushes: [] }, baglam(BUGUN)));
const kur = (ek: Partial<Sources>): FullPool => buildPool({ state: projeli, home: EV, at: null, me: null, whole: true, personal: null, team: null, recent: null, ...ek });
const bul = (p: FullPool, iid: number) => p.issues.find((i) => i.iid === iid);
const acik = (p: FullPool) => p.issues.filter((i) => !i.done).map((i) => i.iid).sort((a, b) => a - b);
const kisiselOkuma = (at: number, isler = oneriIsleri(), linked: RawIssue[] = []) => ({ at, issues: benim(isler), linked });
/** Son değişenlerin tek sayfası. */
const sonOkuma = (at: number, isler: OrnekIs[]) => ({ at, issues: isler.map(ham), me: kisi(deniz) });

test('ekip sekmesi hiç açılmamışsa da kişisel okuma yeter; kapsam sunucu, proje ve hesaptır', () => {
  const p = kur({ state: oku(projeli, benim(oneriIsleri())), at: OGLE, me: deniz.id, personal: kisiselOkuma(OGLE) });
  assert.deepEqual([p.scope, p.known, p.at], ['https://git.test/ekip/isler#101', true, null], 'projenin geri kalanı okunmadığı için tazelik iddia edilmez');
  assert.deepEqual([acik(p), bul(p, 53)!.done], [[12, 18], true], 'GitLab’da açık duran ama tamamlanmış iş aday değildir');
  assert.deepEqual([bul(p, 12)!.tie, bul(p, 12)!.title, bul(p, 12)!.projectId, bul(p, 12)!.link.url], ['assigned', 'KTR | Akım ölçüm devresi doğrulaması', projeId(projeli, 'KTR'), 'https://git.test/ekip/isler/-/issues/12']);
});

test('hiçbir okuma yoksa ya da bağlantı kapalıysa proje bilinmiyor sayılır', () => {
  assert.deepEqual([kur({}).known, kur({}).scope], [false, 'https://git.test/ekip/isler#?']);
  const s = oku(projeli, benim(oneriIsleri())), kapali = kur({ state: s, home: null, at: OGLE });
  assert.deepEqual([kapali.scope, kapali.issues, kapali.known, kapali.others.map((i) => i.iid).sort()], ['yerel', [], false, [12, 18, 53]], 'yerel aramada görünür, modele gitmez');
});

test('ekip okuması bağı, kişileri ve etiketleri getirir', () => {
  const p = kur({ team: ekip(OGLE) });
  assert.deepEqual([acik(p), p.at, p.known], [[12, 18, 25, 31, 33, 40], OGLE, true]);
  assert.deepEqual([12, 25, 31].map((n) => bul(p, n)!.tie), ['assigned', 'mentioned', 'team']);
  assert.deepEqual([bul(p, 31)!.people, bul(p, 31)!.labels], [[{ username: 'ahmet', name: 'Ahmet' }], ['S1::Yazılım', 'S2::Geliştirme', 'S3::Sürücü']]);
});

test('eski ekip önbelleği yeni kişisel okumayı ezmez, yenisi kapananı düşürür', () => {
  const s = oku(projeli, benim(oneriIsleri())), eski = oneriIsleri().filter((i) => i.iid !== 18);
  const once = kur({ state: s, at: OGLE, team: ekip(OGLE - 60 * DK, eski) });
  assert.equal(bul(once, 18)!.done, false, '#18 ekip okunduktan sonra atanmış');
  const sonra = kur({ state: s, at: OGLE, team: ekip(OGLE + DK, eski) });
  assert.equal(bul(sonra, 18)!.done, true, 'daha yeni tam listede yoksa kapanmıştır');
  // Ekip okunduktan sonra kapanan işim, kişisel okumada gelmediği için düşer.
  const kapandi = kur({ state: oku(projeli, benim(eski)), at: OGLE, team: ekip(OGLE - 60 * DK) });
  assert.deepEqual([bul(kapandi, 18)!.done, bul(kapandi, 18)!.tie, bul(kapandi, 31)!.done], [true, 'team', false]);
});

test('yarım kişisel okumada gelmeyen iş kapanmış sayılmaz', () => {
  // #18 bana atanmış, ama okunan sayfalara sığmadı. Ekip onu daha önce görmüştü.
  const gorulen = oneriIsleri().filter((i) => i.iid !== 18), s = oku(projeli, benim(gorulen)), kaynak = { state: s, at: OGLE, team: ekip(OGLE - DK) };
  const on8 = (ek: Partial<Sources>) => { const i = bul(kur({ ...kaynak, ...ek }), 18)!; return [i.done, i.tie]; };
  for (const personal of [kisiselOkuma(OGLE, gorulen), null]) assert.deepEqual([on8({ personal }), on8({ personal, whole: false })], [[true, 'team'], [false, 'assigned']]);
});

test('önerinin kısalmış adı, bilinen tam başlığın yerine geçmez', () => {
  const s = oku(projeli, benim(oneriIsleri()));
  assert.equal(Object.values(s.suggestions).find((x) => x.link?.iid === 12)!.title, 'Akım ölçüm devresi doğrulaması');
  assert.equal(bul(kur({ state: s, at: OGLE, team: ekip(OGLE - DK) }), 12)!.title, 'KTR | Akım ölçüm devresi doğrulaması');
  const yeniAd = oneriIsleri().map((i) => (i.iid === 12 ? { ...i, title: 'KTR | Akım devresi ikinci sürüm' } : i));
  assert.equal(bul(kur({ state: oku(projeli, benim(yeniAd)), at: OGLE, team: ekip(OGLE - DK) }), 12)!.title, 'Akım devresi ikinci sürüm', 'GitLab’da değişen ad korunmaz');
});

test('son değişenler sayfası kısmidir: gelen işi günceller, gelmeyene dokunmaz', () => {
  const [ilk] = oneriIsleri(), kapali = { ...oneriIsleri()[3]!, state: 'closed' }, yeni = { ...ilk!, iid: 77, title: 'KTR | Yedek pil ölçer kartı', assignees: [ahmet], description: '@deniz bakar mısın' };
  const p = kur({ team: ekip(OGLE), recent: sonOkuma(OGLE + DK, [yeni, kapali]) });
  assert.deepEqual([acik(p), p.at], [[12, 18, 25, 33, 40, 77], OGLE + DK], '#31 kapandı, #77 yeni; sayfada olmayan işler duruyor');
  assert.deepEqual([bul(p, 77)!.tie, bul(p, 77)!.people[0]!.username], ['mentioned', 'ahmet']);
  // Daha eski bir sayfa, yeni tam listenin yerine geçmez.
  assert.ok(acik(kur({ team: ekip(OGLE), recent: sonOkuma(OGLE - DK, [kapali]) })).includes(31));
});

test('göreve bağlanan iş, atanmamış olsa da kullanıcının işidir', () => {
  const link = { project: 'ekip/isler', iid: 31, url: 'https://git.test/ekip/isler/-/issues/31' };
  const s = yap(projeli, { type: 'task.add', title: 'Sensörü ölç', projectId: projeId(projeli, 'KTR'), link: link as never }).state;
  const p = kur({ state: s, team: ekip(OGLE) });
  assert.deepEqual([bul(p, 31)!.tie, bul(p, 31)!.title, bul(p, 31)!.projectId], ['linked', 'Pompa sürücüsü | Basınç sensörü kalibrasyonu', projeId(projeli, 'KTR')]);
  // İş başkasına geçse de bağlı görev sürüyorsa, kişisel okumadaki güncel durumu geçerlidir.
  const bagli = kur({ state: s, at: OGLE, personal: kisiselOkuma(OGLE, oneriIsleri(), [oneriIsleri()[3]!] as unknown as RawIssue[]), team: ekip(OGLE - DK) });
  assert.deepEqual([bul(bagli, 31)!.done, bul(bagli, 31)!.tie], [false, 'linked']);
});

test('başka projenin işi yalnız elle seçilebilir', () => {
  const link = { project: 'baska/yer', iid: 5, url: 'https://git.test/baska/yer/-/issues/5' };
  const s = yap(projeli, { type: 'task.add', title: 'Başka yerdeki iş', projectId: null, link: link as never }).state, p = kur({ state: s, team: ekip(OGLE) });
  assert.deepEqual([p.others.map((i) => [i.link.project, i.iid]), p.issues.some((i) => i.iid === 5)], [[['baska/yer', 5]], false]);
});
