import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absorb, type RawIssue } from '../../src/core/gitlab.ts';
import { applyChanges, emptyState, type State } from '../../src/core/model.ts';
import { buildPool, seenIssue, type FullPool, type Sources } from '../../src/core/pool.ts';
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
const kur = (ek: Partial<Sources>): FullPool => buildPool({ state: projeli, home: EV, at: null, me: null, whole: true, dated: [], ended: [], personal: null, team: null, finished: [], listed: null, pages: [], closed: null, ...ek });
const bul = (p: FullPool, iid: number) => p.issues.find((i) => i.iid === iid);
const acik = (p: FullPool) => p.issues.filter((i) => !i.done).map((i) => i.iid).sort((a, b) => a - b);
const kisiselOkuma = (at: number, isler = oneriIsleri(), linked: RawIssue[] = []) => ({ at, issues: benim(isler), linked });
const ozet = (isler: OrnekIs[]) => isler.map((i) => seenIssue(ham(i), kisi(deniz), namesOf(uyeler.map(kisi))));
/** Son değişenlerin tek sayfası. */
const sonOkuma = (at: number, isler: OrnekIs[]): Sources['pages'] => [{ at, latest: true, issues: ozet(isler) }];
/** Havuzun kendi okuduğu açık liste. */
const acikListe = (at: number, whole: boolean, isler = oneriIsleri()): Sources['listed'] => ({ at, whole, issues: ozet(isler.filter((i) => i.state === 'opened')) });

test('ekip sekmesi hiç açılmamışsa da kişisel okuma yeter; kapsam sunucu, proje ve hesaptır', () => {
  const p = kur({ state: oku(projeli, benim(oneriIsleri())), at: OGLE, me: deniz.id, personal: kisiselOkuma(OGLE) });
  assert.deepEqual([p.scope, p.known, p.at], ['https://git.test/ekip/isler#101', true, null], 'projenin geri kalanı okunmadığı için tazelik iddia edilmez');
  assert.deepEqual([acik(p), bul(p, 53)!.done, p.read], [[12, 18], 'finished', 'part'], 'GitLab’da açık duran ama tamamlanmış iş aday değildir');
  assert.deepEqual([bul(p, 12)!.tie, bul(p, 12)!.title, bul(p, 12)!.projectId, bul(p, 12)!.link.url], ['assigned', 'KTR | Akım ölçüm devresi doğrulaması', projeId(projeli, 'KTR'), 'https://git.test/ekip/isler/-/issues/12']);
});

test('hiçbir okuma yoksa ya da bağlantı kapalıysa proje bilinmiyor sayılır', () => {
  assert.deepEqual([kur({}).known, kur({}).scope, kur({}).read], [false, 'https://git.test/ekip/isler#?', 'none']);
  const s = oku(projeli, benim(oneriIsleri())), kapali = kur({ state: s, home: null, at: OGLE });
  assert.deepEqual([kapali.scope, kapali.issues, kapali.known, kapali.others.map((i) => i.iid).sort()], ['yerel', [], false, [12, 18, 53]], 'yerel aramada görünür, modele gitmez');
});

test('ekip okuması bağı, kişileri ve etiketleri getirir', () => {
  const p = kur({ team: ekip(OGLE) });
  assert.deepEqual([acik(p), p.at, p.known, p.read], [[12, 18, 25, 31, 33, 40], OGLE, true, 'project']);
  assert.deepEqual([12, 25, 31].map((n) => bul(p, n)!.tie), ['assigned', 'mentioned', 'team']);
  assert.deepEqual([bul(p, 31)!.people, bul(p, 31)!.labels], [[{ username: 'ahmet', name: 'Ahmet' }], ['S1::Yazılım', 'S2::Geliştirme', 'S3::Sürücü']]);
});

test('eski ekip önbelleği yeni kişisel okumayı ezmez, yenisi kapananı düşürür', () => {
  const s = oku(projeli, benim(oneriIsleri())), eski = oneriIsleri().filter((i) => i.iid !== 18);
  const once = kur({ state: s, at: OGLE, team: ekip(OGLE - 60 * DK, eski) });
  assert.equal(bul(once, 18)!.done, null, '#18 ekip okunduktan sonra atanmış');
  const sonra = kur({ state: s, at: OGLE, team: ekip(OGLE + DK, eski) });
  assert.equal(bul(sonra, 18)!.done, 'gone', 'daha yeni tam listede yoksa kapandığı değil, görünmediği bilinir');
  // Ekip okunduktan sonra kapanan işim, kişisel okumada gelmediği için düşer.
  const kapandi = kur({ state: oku(projeli, benim(eski)), at: OGLE, team: ekip(OGLE - 60 * DK) });
  assert.deepEqual([bul(kapandi, 18)!.done, bul(kapandi, 18)!.tie, bul(kapandi, 31)!.done], ['gone', 'team', null]);
});

test('yarım kişisel okumada gelmeyen iş kapanmış sayılmaz', () => {
  // #18 bana atanmış, ama okunan sayfalara sığmadı. Ekip onu daha önce görmüştü.
  const gorulen = oneriIsleri().filter((i) => i.iid !== 18), s = oku(projeli, benim(gorulen)), kaynak = { state: s, at: OGLE, team: ekip(OGLE - DK) };
  const on8 = (ek: Partial<Sources>) => { const i = bul(kur({ ...kaynak, ...ek }), 18)!; return [i.done, i.tie]; };
  for (const personal of [kisiselOkuma(OGLE, gorulen), null]) assert.deepEqual([on8({ personal }), on8({ personal, whole: false })], [['gone', 'team'], [null, 'assigned']]);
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
  const p = kur({ team: ekip(OGLE), pages: sonOkuma(OGLE + DK, [yeni, kapali]) });
  assert.deepEqual([acik(p), bul(p, 31)!.done, p.at], [[12, 18, 25, 33, 40, 77], 'closed', OGLE + DK], '#31 kapandı, #77 yeni; sayfada olmayan işler duruyor');
  assert.deepEqual([bul(p, 77)!.tie, bul(p, 77)!.people[0]!.username], ['mentioned', 'ahmet']);
  // Daha eski bir sayfa, yeni tam listenin yerine geçmez.
  assert.ok(acik(kur({ team: ekip(OGLE), pages: sonOkuma(OGLE - DK, [kapali]) })).includes(31));
});

test('kapatılmış, açıklamasında %100 yazan ve son tam okumada görünmeyen iş ayrı ayrı bilinir', () => {
  const [bir] = oneriIsleri(), eski = { ...bir!, iid: 60, title: 'KTR | Eski deneme' };
  const p = kur({ pages: sonOkuma(OGLE - DK, [...oneriIsleri(), eski]), listed: acikListe(OGLE, true) });
  assert.deepEqual([51, 53, 60, 12].map((n) => bul(p, n)!.done), ['closed', 'finished', 'gone', null], 'kapandığı okunmuş iş “görünmüyor” diye yeniden adlandırılmaz');
  // Yarım listede olmamak hiçbir şey söylemez.
  const yarim = kur({ pages: sonOkuma(OGLE - DK, [...oneriIsleri(), eski]), listed: acikListe(OGLE, false, [bir!]) });
  assert.deepEqual([[60, 31, 51].map((n) => bul(yarim, n)!.done), yarim.read], [[null, null, 'closed'], 'part']);
  // Daha yeni bir sayfa işi yeniden açık gösterirse açıktır.
  assert.equal(bul(kur({ pages: sonOkuma(OGLE + DK, [eski]), listed: acikListe(OGLE, true) }), 60)!.done, null);
});

test('son kapananlar açık işlerin yanında bilinir, listenin güncel olduğunu söylemez; yeniden açılan iş açıktır', () => {
  const [bir] = oneriIsleri(), eski = { ...bir!, iid: 60, title: 'KTR | Eski deneme', state: 'closed' }, kapanan = (at: number): Sources['closed'] => ({ at, issues: ozet([eski]) });
  const p = kur({ listed: acikListe(OGLE - DK, true), closed: kapanan(OGLE) });
  assert.deepEqual([bul(p, 60)!.done, bul(p, 60)!.tie, acik(p), p.at], ['closed', 'assigned', [12, 18, 25, 31, 33, 40], OGLE - DK]);
  // Kapandığı okunmuş iş, açık listede görünmediği için “görünmüyor” diye yeniden adlandırılmaz.
  assert.equal(bul(kur({ listed: acikListe(OGLE + DK, true), closed: kapanan(OGLE) }), 60)!.done, 'closed');
  assert.equal(bul(kur({ listed: acikListe(OGLE + DK, true, [...oneriIsleri(), { ...eski, state: 'opened' }]), closed: kapanan(OGLE) }), 60)!.done, null, 'sonra yeniden açılmış');
  // Yalnız kapananlar okunduysa projenin açık işleri bilinmiyordur.
  assert.deepEqual([kur({ closed: kapanan(OGLE) }).at, kur({ closed: kapanan(OGLE) }).known], [null, false]);
});

test('açık listeyi havuz kendisi okuduysa ekip işi GitLab sekmesi açılmadan bulunur, kişisel bağ da bilinir', () => {
  const p = kur({ listed: acikListe(OGLE, true) });
  assert.deepEqual([acik(p), p.known, p.read, p.at], [[12, 18, 25, 31, 33, 40], true, 'project', OGLE]);
  assert.deepEqual([12, 25, 31].map((n) => [bul(p, n)!.tie, bul(p, n)!.people[0]!.username]), [['assigned', 'deniz'], ['mentioned', 'osman'], ['team', 'ahmet']]);
  // Hangi okuma yeniyse onun söylediği geçer.
  const kapandi = oneriIsleri().filter((i) => i.iid !== 31), at = (liste: number, sekme: number) => bul(kur({ listed: acikListe(liste, true), team: ekip(sekme, kapandi) }), 31)!.done;
  assert.deepEqual([at(OGLE, OGLE - DK), at(OGLE, OGLE + DK)], [null, 'gone']);
});

test('son tarih yalnız işin kendi alanından gelir, milestone tarihi onun yerine geçmez', () => {
  const [bir, iki] = benim(oneriIsleri()), tasli = { ...iki!, due_date: null, milestone: { due_date: '2026-12-31' } } as RawIssue, s = oku(projeli, [bir!, tasli]);
  const son = (ek: Partial<Sources>) => [12, 18].map((n) => bul(kur({ state: s, at: OGLE, ...ek }), n)!.due);
  assert.equal(Object.values(s.suggestions).find((x) => x.link?.iid === 18)!.link!.due, '2026-12-31', 'öneride milestone tarihi yazar');
  assert.deepEqual(son({ dated: [12] }), ['2026-12-28', null], 'program yeni açıldıysa hangi tarihin işin kendisinden geldiği kayıttan bilinir');
  assert.deepEqual(son({}), [null, null], 'bilinmiyorsa tarih yok sayılır');
  assert.deepEqual(son({ personal: { at: OGLE, issues: [bir!, tasli], linked: [] } }), ['2026-12-28', null]);
  assert.deepEqual(son({ listed: acikListe(OGLE + DK, true) }), ['2026-12-28', null]);
});

test('program yeni açılmışken %100 tamamlanan iş kayıttan da bilinir', () => {
  const s = oku(projeli, benim(oneriIsleri()));
  assert.deepEqual([bul(kur({ state: s, at: OGLE, ended: [53] }), 53)!.done, bul(kur({ state: s, at: OGLE }), 53)!.done], ['finished', null]);
});

test('göreve bağlanan iş, atanmamış olsa da kullanıcının işidir', () => {
  const link = { project: 'ekip/isler', iid: 31, url: 'https://git.test/ekip/isler/-/issues/31' };
  const s = yap(projeli, { type: 'task.add', title: 'Sensörü ölç', projectId: projeId(projeli, 'KTR'), link: link as never }).state;
  const p = kur({ state: s, team: ekip(OGLE) });
  assert.deepEqual([bul(p, 31)!.tie, bul(p, 31)!.title, bul(p, 31)!.projectId], ['linked', 'Pompa sürücüsü | Basınç sensörü kalibrasyonu', projeId(projeli, 'KTR')]);
  // İş başkasına geçse de bağlı görev sürüyorsa, kişisel okumadaki güncel durumu geçerlidir.
  const bagli = kur({ state: s, at: OGLE, personal: kisiselOkuma(OGLE, oneriIsleri(), [oneriIsleri()[3]!] as unknown as RawIssue[]), team: ekip(OGLE - DK) });
  assert.deepEqual([bul(bagli, 31)!.done, bul(bagli, 31)!.tie], [null, 'linked']);
});

test('başka projenin işi yalnız elle seçilebilir', () => {
  const link = { project: 'baska/yer', iid: 5, url: 'https://git.test/baska/yer/-/issues/5' };
  const s = yap(projeli, { type: 'task.add', title: 'Başka yerdeki iş', projectId: null, link: link as never }).state, p = kur({ state: s, team: ekip(OGLE) });
  assert.deepEqual([p.others.map((i) => [i.link.project, i.iid]), p.issues.some((i) => i.iid === 5)], [[['baska/yer', 5]], false]);
});
