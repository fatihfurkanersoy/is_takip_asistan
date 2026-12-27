import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Command } from '../../src/core/commands.ts';
import type { Day } from '../../src/core/dates.ts';
import { applyChanges, emptyState, type IssueLink, type State } from '../../src/core/model.ts';
import { dayDeliveries, deliveries, myIssues } from '../../src/core/my-issues.ts';
import { isActive, mentionsIn, namesOf, roster, toTeamIssue, withSaid, type RawPerson, type Team } from '../../src/core/team.ts';
import { ahmet, BUGUN, deniz, eda, ornekIs, ornekIsler, ornekYorumlar, osman, uyeler, type OrnekIs, type OrnekKisi } from '../ekip-ornek.ts';
import { an, bul, yap } from './yardim.ts';

const SUNUCU = 'https://git.test', kisi = ({ id, username, name, avatar_url }: OrnekKisi): RawPerson => ({ id, username, name, avatar: avatar_url });
/** Ana sürecin okuduğu ekip: kapalı ve tamamlanmış işler yoktur, yorumlarda anılanlar eklenmiştir. */
function ekip(isler: OrnekIs[] = ornekIsler(), ben: OrnekKisi | null = deniz): Team {
  const issues = isler.map((i) => ({ ...i, labels: i.labels ?? [], assignees: i.assignees.map(kisi), notes: null })).filter(isActive);
  const people = roster({ me: ben && kisi(ben), members: uyeler.map(kisi), issues }), adlar = namesOf(people), yorumlar = ornekYorumlar();
  return {
    key: 'deneme', project: 'ekip/isler', me: ben?.id ?? null, people, at: 0, gaps: { members: false, notes: 0 },
    issues: issues.map((i) => withSaid(toTeamIssue(i, `${SUNUCU}/ekip/isler/-/issues/${i.iid}`, adlar), (yorumlar[i.iid] ?? []).filter((y) => !y.system).flatMap((y) => mentionsIn(y.body, adlar)), adlar)),
  };
}
let sira = 0;
const kur = (...komutlar: Command[]) => komutlar.reduce((s, k) => yap(s, k, { today: BUGUN, now: an(BUGUN), id: () => `k${++sira}` }).state, emptyState());
const bag = (iid: number, ek: Partial<IssueLink> = {}): IssueLink => ({ project: 'ekip/isler', iid, url: `${SUNUCU}/ekip/isler/-/issues/${iid}`, state: 'opened', due: null, spent: 0, estimate: 0, ...ek });
const gorev = (title: string, due: Day | null, link: IssueLink | null = null, ek: object = {}): Command => ({ type: 'task.add', title, projectId: null, due, link, ...ek }) as Command;
const liste = (s: State, t = ekip()) => myIssues(s, t, SUNUCU).map((m) => (m.mention ? `@${m.issue.iid}` : `${m.issue.iid}`)).join(' ');
const yaz = (teslimler: ReturnType<typeof deliveries>) => teslimler.map((d) => `${d.day.slice(5)} ${d.mine ? `#${d.mine.issue.iid}` : d.tasks[0]!.title}${d.mine && d.tasks.length ? ` (${d.tasks.map((x) => x.title).join(', ')})` : ''}`);
const takvim = (s: State, from: Day, to: Day, t = ekip()) => yaz(deliveries(s, myIssues(s, t, SUNUCU), from, to));

test('Issues: atanan ve anıldığım işler tek listede son güne göre; aynı günde ve tarihsizlerde önce atananlar', () => {
  // 56 yalnız yorumda, 38 ile 2 yalnız açıklamada anılıyor. 47 hem atanmış hem anılmış, bir kez görünür.
  assert.equal(liste(emptyState()), '47 @38 52 @2 1 @56 @61');
  assert.equal(liste(emptyState(), ekip([...ornekIsler(), ornekIs(90, 'Tarihsiz iş', '2026-12-01', null, [deniz]), ornekIs(91, 'Bugün biten', '2026-12-01', BUGUN, [deniz, eda], '@deniz'), ornekIs(92, 'Bugün, yalnız anıldım', '2026-12-01', BUGUN, [], '@deniz')])), '47 91 @38 @92 52 @2 1 @56 90 @61');
});

test('kapalı, tamamlanmış ve başkasının işi listeye girmez; kimlik doğrulanamazsa liste boştur', () => {
  const nolar = myIssues(emptyState(), ekip(), SUNUCU).map((m) => m.issue.iid);
  for (const iid of [79, 81, 49, 42, 71, 75, 67]) assert.ok(!nolar.includes(iid), `#${iid}`);
  assert.equal(liste(emptyState(), ekip(ornekIsler(), null)), '');
  assert.equal(liste(emptyState(), ekip(ornekIsler(), ahmet)), '@47 49 @2 @61');
});

test('göreve bağlı iş listede kalır, görevi bitirmek onu kaldırmaz', () => {
  let s = kur(gorev('Kartı doğrula', '2026-12-25', bag(52)), gorev('Yalnız benim işim', '2026-12-25'));
  const [once] = myIssues(s, ekip(), SUNUCU).filter((m) => m.issue.iid === 52);
  assert.deepEqual(once!.tasks.map((t) => t.title), ['Kartı doğrula']);
  s = yap(s, { type: 'task.done', id: bul(s, 'Kartı doğrula').id, done: true }).state;
  assert.equal(liste(s), '47 @38 52 @2 1 @56 @61');
  assert.deepEqual(myIssues(s, ekip(), SUNUCU).find((m) => m.issue.iid === 52)!.tasks, [], 'biten görev açık görev sayılmaz');
});

test('işin projesi: kullanıcının seçtiği, sonra başlıktaki ad, sonra etiket; bilinmiyorsa boş', () => {
  let s = kur({ type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' } as Command, { type: 'project.add', name: 'Batarya', color: '#ffd052', icon: 'battery' } as Command);
  const id = (ad: string) => Object.values(s.projects).find((p) => p.name === ad)!.id;
  const isler = [
    ornekIs(1, 'Motor ECU | Toplantı&Destek', '2026-12-01', null, [deniz]), ornekIs(2, 'Kalibrasyon', '2026-12-01', null, [deniz], null, { labels: ['S3::Batarya'] }),
    ornekIs(3, 'Bilinmeyen iş', '2026-12-01', null, [deniz]), ornekIs(4, 'Motor ECU | Aslında batarya', '2026-12-01', null, [deniz]),
  ];
  s = yap(s, { type: 'task.add', title: 'Başka projeye bağlandı', projectId: id('Batarya'), link: bag(4) } as Command).state;
  const yeri = Object.fromEntries(myIssues(s, ekip(isler), SUNUCU).map((m) => [m.issue.iid, m.projectId]));
  assert.deepEqual(yeri, { 1: id('Motor ECU'), 2: id('Batarya'), 3: null, 4: id('Batarya') });
});

test('aynı işin aynı günkü teslimi bir kez sayılır, görevlerine ulaşılır; tarihi farklı görev kendi gününde durur', () => {
  const s = kur(
    gorev('Aynı gün, birinci', '2026-12-25', bag(52)), gorev('Aynı gün, ikinci', '2026-12-25', bag(52)), gorev('Daha erken bitecek', '2026-12-15', bag(52)),
    gorev('Kart doğrulama', '2026-12-25'), gorev('Tarihsiz görev', null, bag(1)),
  );
  assert.deepEqual(takvim(s, '2026-12-01', '2026-12-31'), [
    '12-15 Daha erken bitecek', '12-20 #47', '12-23 #38', '12-25 #52 (Aynı gün, ikinci, Aynı gün, birinci)', '12-25 Kart doğrulama', '12-29 #2', '12-31 #1 (Tarihsiz görev)',
  ], 'adı aynı olan bağsız görev birleşmez, son günü olmayan görev ayrı bir teslim değildir, işinden ulaşılır');
  assert.deepEqual(takvim(s, '2027-01-01', '2027-01-31'), ['01-01 #56'], 'ocak yalnız ocağın işlerini alır');
});

test('#428: işin kendi son günü yoksa milestone’unki geçerlidir, ikisi de yoksa iş tarihsizdir', () => {
  const YIL = ['2026-01-01', '2026-12-31'] as const, tas = (due_date: string | null) => ({ id: 9, title: 'Sürüm 2.4', due_date });
  const oku = (son: Day | null, milestone: OrnekIs['milestone']) => ekip([ornekIs(428, 'Batarya testi', '2026-06-01', son, [deniz], null, { milestone })]);
  // Tarihi GitLab’dan alan görev, son okumada bir önceki tarihle kalmış olabilir.
  const izleyen = (due: Day | null) => { const s = kur(gorev('Batarya testi', due, bag(428, { due }))), id = bul(s, 'Batarya testi').id; return { ...s, tasks: { ...s.tasks, [id]: { ...s.tasks[id]!, dueSetAt: null } } }; };
  const adimlar: [Day | null, OrnekIs['milestone'], string | null][] = [
    [null, null, null], [null, tas('2026-06-30'), '06-30'], ['2026-07-03', tas('2026-06-30'), '07-03'], ['2026-07-03', tas('2026-07-08'), '07-03'], [null, tas('2026-07-08'), '07-08'], [null, null, null],
  ];
  let once: Day | null = null;
  for (const [son, milestone, beklenen] of adimlar) {
    const t = oku(son, milestone);
    assert.deepEqual(takvim(emptyState(), ...YIL, t), beklenen ? [`${beklenen} #428`] : [], `${son} / ${milestone?.due_date}`);
    if (beklenen) assert.deepEqual(takvim(izleyen(once), ...YIL, t), [`${beklenen} #428 (Batarya testi)`], 'aynı işin ikinci teslimi olmaz');
    once = t.issues[0]!.due;
  }
  assert.deepEqual(takvim(kur(gorev('Kendi tarihim', '2026-06-20', bag(428))), ...YIL, oku('2026-07-03', null)), ['06-20 Kendi tarihim', '07-03 #428'], 'kullanıcının koyduğu tarih durur');
  assert.equal(liste(emptyState(), oku(null, null)), '428');
});

test('başlığın işi, altındaki görevlerin de işidir; görevin kendi işi varsa o geçerlidir', () => {
  let s = kur({ type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' } as Command);
  const projectId = Object.keys(s.projects)[0]!;
  s = yap(s, { type: 'task.add', title: 'Başlık altındaki', projectId, newSection: 'Paket', due: '2026-12-25' } as Command).state;
  const sectionId = Object.keys(s.sections)[0]!;
  s = yap(s, { type: 'section.link', id: sectionId, link: bag(52) } as Command).state;
  s = yap(s, { type: 'task.add', title: 'Kendi işi olan', projectId, sectionId, due: '2026-12-25', link: bag(1) } as Command).state;
  assert.deepEqual(takvim(s, '2026-12-25', '2026-12-25'), ['12-25 #52 (Başlık altındaki)', '12-25 Kendi işi olan']);
});

test('aynı numara başka sunucuda ya da başka projede başka bir iştir', () => {
  const s = kur(
    gorev('Başka sunucudaki', '2026-12-25', bag(52, { url: 'https://baska.test/ekip/isler/-/issues/52' })),
    gorev('Başka projedeki', '2026-12-25', bag(52, { project: 'gomulu/ecu', url: `${SUNUCU}/gomulu/ecu/-/issues/52` })),
  );
  assert.deepEqual(takvim(s, '2026-12-25', '2026-12-25'), ['12-25 #52', '12-25 Başka projedeki', '12-25 Başka sunucudaki']);
});

test('sunucu kendine başka bir ad verdiyse de iş tanınır', () => {
  // Kullanıcı sunucuyu IP’siyle yazmış, GitLab işlerin adresini kendi adıyla veriyor. Okunan öneri bu adı öğretir.
  const s0 = applyChanges(emptyState(), [{ t: 'suggestions', id: 'gl:is:ekip/isler#47', b: null, a: {
    id: 'gl:is:ekip/isler#47', kind: 'task', source: 'gitlab', projectId: null, taskId: null, title: 'Ölçüm raporu', reason: '#47', due: null, link: bag(47, { url: 'https://gitlab.sirket.test/ekip/isler/-/issues/47' }), steps: [], state: 'open', createdAt: 0,
  } }]);
  const s = yap(s0, gorev('Kartı doğrula', '2026-12-25', bag(52, { url: 'https://gitlab.sirket.test/ekip/isler/-/issues/52' }))).state;
  assert.deepEqual(takvim(s, '2026-12-25', '2026-12-25'), ['12-25 #52 (Kartı doğrula)']);
});

test('günün altı: bugünde geciken görevler kendi adıyla başta gelir, başka günde yalnız o gün bitenler vardır', () => {
  const gun = (s: State, day: Day, today: Day) => yaz(dayDeliveries(s, myIssues(s, ekip(), SUNUCU), day, today));
  let s = kur(gorev('Dünkü', '2026-12-24'), gorev('Eski, işe bağlı', '2026-12-20', bag(52)), gorev('Bugünkü', '2026-12-25'), gorev('Yarınki', '2026-12-26'), gorev('Tarihsiz', null), gorev('Biten', '2026-12-23'));
  s = yap(s, { type: 'task.done', id: Object.values(s.tasks).find((t) => t.title === 'Biten')!.id, done: true } as Command).state;
  assert.deepEqual(gun(s, '2026-12-25', '2026-12-25'), ['12-20 Eski, işe bağlı', '12-24 Dünkü', '12-25 #52', '12-25 Bugünkü']);
  assert.deepEqual([gun(s, '2026-12-24', '2026-12-25'), gun(s, '2026-12-26', '2026-12-25')], [['12-24 Dünkü'], ['12-26 Yarınki']]);
});

test('raftaki projenin görevi teslimlerde görünmez, GitLab işi görünür', () => {
  let s = kur({ type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' } as Command);
  const id = Object.keys(s.projects)[0]!;
  s = yap(s, { type: 'task.add', title: 'Raftaki görev', projectId: id, due: '2026-12-25', link: bag(52) } as Command).state;
  s = yap(s, { type: 'project.archive', id, archived: true } as Command).state;
  assert.deepEqual(takvim(s, '2026-12-25', '2026-12-25'), ['12-25 #52']);
});

test('yalnız başkalarının işi olan projede hiçbir şey görünmez', () => {
  assert.equal(liste(emptyState(), ekip([ornekIs(1, 'Onun', '2026-12-01', '2026-12-25', [osman]), ornekIs(2, 'Kimsenin', '2026-12-01', '2026-12-25', [])])), '');
});
