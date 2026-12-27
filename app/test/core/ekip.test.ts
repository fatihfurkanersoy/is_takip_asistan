import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chosen, deadline, donePercent, initials, inOrder, isActive, isMine, keepKnown, kindOf, labelsOf, mentionsIn, namesOf, readChoice, roster, shortName, START_CHOICE, teamView, toggleMine, togglePerson, toTeamIssue, visiblePeople,
  withSaid, type People, type RawPerson, type RawTeamIssue, type Team, type TeamFilter, type TeamReading, type TeamView, type Who,
} from '../../src/core/team.ts';
import { ahmet, BUGUN, deniz, eda, ornekIs, ornekIsler, ornekYorumlar, osman, uyeler, type OrnekIs, type OrnekKisi } from '../ekip-ornek.ts';

const kisi = ({ id, username, name, avatar_url }: OrnekKisi): RawPerson => ({ id, username, name, avatar: avatar_url });
const ham = (i: OrnekIs): RawTeamIssue => ({ ...i, labels: i.labels ?? [], assignees: i.assignees.map(kisi), notes: null });
/** Ana sürecin yaptığı birleştirme: okunan bilgi, yorumlarda bulunan kişilerle ekibe dönüşür. */
function ekip(isler: OrnekIs[], { ben = deniz as OrnekKisi | null, uye = uyeler as OrnekKisi[] | null, yorumlar = {} as Record<number, { system: boolean; body: string }[]> } = {}): Team {
  const okunan: TeamReading = { me: ben && kisi(ben), members: uye && uye.map(kisi), issues: isler.map(ham).filter(isActive) };
  const people = roster(okunan), adlar = namesOf(people);
  return {
    key: 'deneme', project: 'ekip/isler', me: ben?.id ?? null, people: people.map(({ id, username, name }) => ({ id, username, name })), at: 0, gaps: { members: !uye, notes: 0 },
    issues: okunan.issues.map((i) => withSaid(toTeamIssue(i, '', adlar), (yorumlar[i.iid] ?? []).filter((y) => !y.system).flatMap((y) => mentionsIn(y.body, adlar)), adlar)),
  };
}
const ornek = () => ekip(ornekIsler(), { yorumlar: ornekYorumlar() });
const HEPSI: TeamFilter = { people: null, text: '', label: null, late: false, undated: false, order: 'most', mentions: true };
const bak = (t: Team, f: Partial<TeamFilter> = {}, gun = BUGUN) => teamView(t, { ...HEPSI, ...f }, gun);
const nolar = (v: TeamView) => v.issues.map((i) => i.iid);
const satirlar = (v: TeamView) => Object.fromEntries(v.groups.map((g) => [g.person?.username ?? 'atanmamış', g.lines.map((l) => (l.mention ? `@${l.issue.iid}` : `${l.issue.iid}`)).join(' ')]));

test('ekip: dört kişi ve Atanmamış, on farklı iş on altı çubukta, iki geciken bir kez sayılır', () => {
  const v = bak(ornek());
  assert.deepEqual(satirlar(v), { deniz: '47 @38 52 @2 1 @56', ahmet: '@47 49 @2', osman: '@2 @1 42', eda: '71 @52 56', atanmamış: '75' });
  assert.equal(v.groups.reduce((n, g) => n + g.lines.length, 0), 16);
  assert.deepEqual([v.issues.length, v.late, v.undated], [10, 2, 2]);
  assert.deepEqual(v.groups.map((g) => g.late), [1, 1, 1, 0, 0], '#47 iki satırda da gecikmiş görünür, toplamda bir iştir');
});

test('Bana özel: atananlar ile etiketlenenler, son tarih sırasıyla', () => {
  const v = bak(ornek(), { people: 'me' });
  assert.deepEqual(nolar(v), [47, 38, 52, 2, 1, 56]);
  assert.deepEqual([v.groups.length, v.issues.length, v.late, v.undated], [1, 6, 1, 1]);
});

test('iki kişi seçilince en az biriyle ilgili işler görünür', () => {
  const v = bak(ornek(), { people: [deniz.id, ahmet.id] });
  assert.deepEqual([v.issues.length, v.groups.reduce((n, g) => n + g.lines.length, 0), v.late, v.undated], [7, 9, 1, 1]);
  assert.deepEqual(v.groups.map((g) => g.who), [deniz.id, ahmet.id]);
});

test('listede her iş bir satırdır, tarihsizler istenince en sona gelir', () => {
  assert.deepEqual(nolar(bak(ornek())), [47, 71, 38, 52, 49, 2, 75, 1, 56, 42]);
  const v = bak(ornek(), { undated: true });
  assert.deepEqual(nolar(v), [47, 71, 38, 52, 49, 2, 75, 1, 56, 42, 61, 67]);
  assert.equal(v.issues.at(-1)!.due, null, 'milestone’un da tarihi yoksa iş tarihsizdir');
  assert.deepEqual([v.late, v.undated], [2, 2]);
  assert.equal(satirlar(v).deniz, '47 @38 52 @2 1 @56 @61');
  const { assigned, mentioned } = v.issues.find((i) => i.iid === 2)!;
  assert.deepEqual([assigned, mentioned], [[], [deniz.id, ahmet.id, osman.id]]);
});

test('kapalı ve tamamlanmış iş hiçbir süzgeçle geri gelmez', () => {
  const t = ornek();
  for (const f of [{}, { undated: true }, { people: 'me' as const }, { people: [eda.id] }, { text: '#81' }, { text: '#79' }, { late: true, undated: true }]) {
    assert.ok(!nolar(bak(t, { undated: true, ...f })).some((n) => n === 79 || n === 81), JSON.stringify(f));
  }
  assert.ok(nolar(bak(t)).includes(47), 'yüzde 75’i biten iş görünür');
});

test('başka birinin işi bana sayılmaz: e-posta, kod, sistem notu ve benzer kullanıcı adı', () => {
  const t = ornek(), bagli = t.issues.filter((i) => [...i.assigned, ...i.mentioned].includes(deniz.id)).map((i) => i.iid);
  for (const iid of [49, 42, 71, 75, 67]) assert.ok(!bagli.includes(iid), `#${iid}`);
  assert.deepEqual(t.issues.find((i) => i.iid === 75)!.mentioned, []);
});

test('kişi etiketleri tam adla eşleşir', () => {
  const adlar = namesOf([{ id: 1, username: 'ali' }, { id: 2, username: 'ali.can' }, { id: 3, username: 'can_k-2' }, { id: 4, username: 'Zeynep' }, { id: 5, username: 'veli-' }]);
  const kim = (metin: string) => mentionsIn(metin, adlar);
  assert.deepEqual(kim('@ali proje çalışanı\n@ALI yeniden\n@zeynep takım lideri'), [1, 4]);
  assert.deepEqual(kim('@ali.can ve @can_k-2.'), [2, 3], 'nokta, alt çizgi ve tire ada dahildir, cümlenin noktası değil');
  assert.deepEqual(kim('(@ali), “@zeynep”: @ali’nin işi, sorumlu:@ali.can!'), [1, 4, 2]);
  assert.deepEqual(kim('**@ali** _@zeynep_ ~~@ali.can~~ | @can_k-2 |'), [1, 4, 2, 3]);
  assert.deepEqual(kim('@ali/@zeynep'), [1, 4]);
  assert.deepEqual(kim('@veli- ve @ali-'), [5, 1]);
  for (const metin of [
    'ali@ali.example', 'ekip@ali', 'a.b+c@ali', '@ali2', '@alican', '@aliş', 'x@zeynep', '@ali.canan', '@bilinmeyen', '@ekip/ali', '@ali/alt-grup', '\\@ali',
    'https://git.test/@ali', 'http://ali:x@ali/yol', 'git.test/ekip/@ali', 'www.ornek.test/@ali', 'mailto:@ali',
    '`@ali`', '`` kod ` @ali ``', '```\n@ali\n```', '~~~sh\n@ali\n```\n@ali\n~~~', '- madde\n  ```\n  @ali\n  ```', '```\nkapanmayan @ali', 'Örnek:\n\n    @ali\n\n    @ali',
    '<!-- @ali -->', '<!--\nŞablon:\n@ali proje çalışanı\n-->', 'metin <!-- @ali --> metin', '<code>@ali</code>', '', '@', '@@', '@ ali',
  ]) assert.deepEqual(kim(metin), [], metin);
  assert.deepEqual(kim('- madde\n\n    @ali maddenin altında'), [1], 'listenin altındaki girinti kod değildir');
  assert.deepEqual(kim('- `açık kalan tırnak\n- @ali\n- bir ` daha'), [1], 'tırnak başka maddeye taşmaz');
  assert.deepEqual(kim('```\nkod\n```\n@ali'), [1]);
  assert.deepEqual(kim('`a` @ali `b`'), [1]);
  assert.deepEqual(kim('<!-- not --> @ali'), [1]);
  assert.deepEqual(mentionsIn(null, adlar), []);
});

test('uzun ve bozuk metin okumayı kilitlemez', () => {
  const adlar = namesOf([{ id: 1, username: 'ali' }]), basla = process.cpuUsage();
  for (const parca of ['`', '``` ', '<!--', '<code>', '_', 'a.', '@a/', '@', '\n', ' ', '-', 'http:', '\n    ', '`\n- ', 'Tamamlanan Kısım:,']) {
    const metin = parca.repeat(Math.ceil(300_000 / parca.length));
    mentionsIn(`${metin} @ali`, adlar);
    donePercent(metin);
  }
  // Geçen saat değil işlemci süresi ölçülür, meşgul bilgisayar sonucu değiştirmez.
  const { user, system } = process.cpuUsage(basla), ms = Math.round((user + system) / 1000);
  assert.ok(ms < 4000, `${ms} ms`);
});

test('tamamlanma yalnız şablondaki satırdan okunur', () => {
  const cizim = (satir: string) => `Metin\n\n\`\`\`mermaid\ngantt\n    ${satir}\n\`\`\`\n`;
  assert.equal(donePercent(cizim('Tamamlanan Kısım: done, t1, 0, 100')), 100);
  assert.equal(donePercent(cizim('Tamamlanan Kısım: done, t1, 0, 75')), 75);
  assert.equal(donePercent(cizim('Tamamlanan Kısım: done, t1, 0, 5')), 5);
  assert.equal(donePercent(cizim('TAMAMLANAN KISIM :done, t1, 0, %100')), 100);
  assert.equal(donePercent('Tamamlanan Kısım: done, t1, 0, 100'), 100, 'çizim yoksa açıklamaya bakılır');
  assert.equal(donePercent('- **Tamamlanan Kısım:** 40%'), 40);
  assert.equal(donePercent(`Tamamlanan Kısım: 100\n${cizim('Tamamlanan Kısım: done, t1, 0, 60')}`), 60, 'önce çizim');
  assert.equal(donePercent(cizim('Tamamlanan Kısım: done, t1, 0, 20\n    Tamamlanan Kısım: done, t2, 0, 100')), 100, 'son geçerli değer');
  assert.equal(donePercent(cizim('Tamamlanan Kısım: done, t1, 0, 100\r')), 100);
  for (const metin of [
    null, '', 'done', '%100 bitti', 'Tamamlandı: 100', cizim('Test: done, t1, 0, 100'), cizim('Tamamlanan Kısım: done'), cizim('Tamamlanan Kısım: done, t1, 0,'), cizim('Tamamlanan Kısım: done, t1, 0, 1000'),
    cizim('Tamamlanan Kısım: done, t1, 0, yüz'), cizim('%% Tamamlanan Kısım: done, t1, 0, 100'), '- [x] Bir\n- [x] İki', 'Raporda Tamamlanan Kısım: 100 yazıyordu', '<!--\nTamamlanan Kısım: done, t1, 0, 100\n-->',
  ]) assert.notEqual(donePercent(metin), 100, String(metin));
  assert.equal(donePercent(cizim('Tamamlanan Kısım: done')), null);
  assert.equal(donePercent('Tamamlanan Kısım: done, t1, 0, 99.6'), 99.6, 'yuvarlanıp yüzde yüz sayılmaz');
});

test('kalan süre takvim günüyle sayılır, son gün gecikme değildir', () => {
  const son = (due: string, gun = BUGUN) => { const d = deadline(due, gun)!; return `${d.tone} ${d.short} · ${d.text}`; };
  assert.equal(son('2026-12-20'), 'late 20 Ara · 3 gün gecikti');
  assert.equal(son('2026-12-22'), 'late 22 Ara · 1 gün gecikti');
  assert.equal(son('2026-12-23'), 'today 23 Ara · Bugün');
  assert.equal(son('2026-12-25'), 'ahead 25 Ara · 2 gün kaldı');
  assert.equal(son('2027-01-09'), 'ahead 9 Oca · 17 gün kaldı', 'ay ve yıl geçişi');
  assert.equal(son('2026-12-23', '2026-12-24'), 'late 23 Ara · 1 gün gecikti', 'gece yarısından sonra');
  assert.equal(son('2028-01-09'), 'ahead 9 Oca 2028 · 382 gün kaldı');
  assert.equal(deadline(null, BUGUN), null);
});

test('açılış yerel gündür, bozuk tarih yerine başka gün konmaz', () => {
  const adlar = namesOf([]), oku = (ek: Partial<OrnekIs>) => toTeamIssue(ham(ornekIs(1, 'İş', '2026-12-01', '2026-12-05', [], null, ek)), '', adlar);
  const gece = new Date(2026, 11, 2, 0, 30);
  assert.equal(oku({ created_at: gece.toISOString() }).opened, '2026-12-02');
  for (const created_at of [null, '', 'dün', '2026-13-45T00:00:00Z']) assert.equal(oku({ created_at }).opened, null, String(created_at));
  assert.equal(oku({ due_date: '2026-02-31' }).due, null);
});

test('ekip listesi: önce ben, sonra kayıt sırası; aynı adlı iki kişi birleşmez, üye olmayan atanan eklenir', () => {
  const baska = { id: 900, username: 'ahmet.k', name: 'Ahmet', avatar_url: null }, disari = { id: 50, username: 'dis', name: 'Dış Kişi', avatar_url: null };
  const t = ekip([ornekIs(1, 'İş', '2026-12-01', '2026-12-30', [disari, baska])], { ben: osman, uye: [eda, osman, ahmet, baska] });
  assert.deepEqual(t.people.map((p) => p.username), ['osman', 'dis', 'ahmet', 'eda', 'ahmet.k']);
  assert.equal(new Set(t.people.map((p) => p.id)).size, 5);
  const [ben, , a1, , a2] = t.people;
  assert.equal(shortName(ben!, t.people), 'Osman');
  assert.deepEqual([shortName(a1!, t.people), shortName(a2!, t.people)], ['Ahmet (@ahmet)', 'Ahmet (@ahmet.k)']);
  assert.deepEqual(t.people.map(initials), ['O', 'DK', 'A', 'E', 'A']);
  assert.equal(initials({ name: 'ırmak iz', username: 'x' }), 'Iİ');
});

test('atama etiketten önce gelir, kişi başına tek satır olur', () => {
  const t = ekip([ornekIs(5, '@ahmet için', '2026-12-01', '2026-12-30', [ahmet], '@ahmet @AHMET @deniz')], { yorumlar: { 5: [{ system: false, body: '@ahmet @deniz' }] } });
  assert.deepEqual([t.issues[0]!.assigned, t.issues[0]!.mentioned], [[ahmet.id], [deniz.id]]);
  assert.deepEqual(satirlar(bak(t)), { deniz: '@5', ahmet: '5' });
});

const uye = (id: number, username: string): OrnekKisi => ({ id, username, name: username, avatar_url: null });
const gorunen = (t: Team, secili: Who[] | null = null, anilan = true) => visiblePeople(t, secili, anilan).map((p) => p.username).join(' ');
const kutu = (secili: People, kim: Who, t: Team, anilan = true) => togglePerson(secili, kim, t, anilan);

test('menüde ve çizelgede yalnız açık işi olan kişiler vardır, öbür üyeler içeride bilinir', () => {
  const selin = uye(105, 'selin'), can = uye(106, 'can');
  const t = ekip([
    ornekIs(1, 'İş', '2026-12-01', '2026-12-30', [ahmet], '@ahmet proje çalışanı'),
    ornekIs(2, '@osman için taslak', '2026-12-01', '2026-12-28', []),
    ornekIs(3, 'Tarihi belirsiz', '2026-12-01', null, [eda]),
    ornekIs(4, 'Tamamlanan', '2026-12-01', '2026-12-20', [selin], 'Tamamlanan Kısım: done, t1, 0, 100'),
    ornekIs(5, 'Kapatılan', '2026-12-01', '2026-12-20', [selin], '@selin', { state: 'closed' }),
    ornekIs(6, 'Sahipsiz', '2026-12-01', '2026-12-29', [], 'Kod: `@selin`, adres: selin@can.example'),
  ], { uye: [...uyeler, selin, can], yorumlar: { 1: [{ system: false, body: '@can bakabilir misin?' }, { system: true, body: 'assigned to @selin' }] } });
  assert.equal(t.people.map((p) => p.username).join(' '), 'deniz ahmet osman eda selin can', 'üyelerin hepsi içeride durur');
  // Atanan ve anılan ahmet bir kez, yalnız başlıkta ya da yorumda anılan ve yalnız tarihsiz işi olan da görünür.
  assert.equal(gorunen(t), 'ahmet osman eda can');
  assert.deepEqual(satirlar(bak(t)), { ahmet: '1', osman: '@2', eda: '', can: '@1', atanmamış: '6' });
  assert.deepEqual(satirlar(bak(t, { undated: true })), { ahmet: '1', osman: '@2', eda: '3', can: '@1', atanmamış: '6' });
  // Arama kişilerin kimler olduğunu değiştirmez.
  assert.deepEqual(satirlar(bak(t, { text: '#6' })), { ahmet: '', osman: '', eda: '', can: '', atanmamış: '6' });
  // Hiç kimsenin işi yoksa kimse yazılmaz, sahipsiz iş yine görünür.
  const bos = ekip([ornekIs(6, 'Sahipsiz', '2026-12-01', '2026-12-29', [])]);
  assert.deepEqual([gorunen(bos), satirlar(bak(bos))], ['', { atanmamış: '6' }]);
});

test('seçilmiş kişinin işi bitse de adı durur, Bana özel işsizken de çalışır', () => {
  const t = ekip([ornekIs(1, 'İş', '2026-12-01', '2026-12-30', [ahmet]), ornekIs(2, 'Öbür iş', '2026-12-01', '2026-12-30', [eda])]);
  const secim = keepKnown([osman.id, eda.id], t) as Who[];
  assert.deepEqual([secim, gorunen(t), gorunen(t, secim)], [[osman.id, eda.id], 'ahmet eda', 'ahmet osman eda']);
  assert.deepEqual(satirlar(bak(t, { people: secim })), { osman: '', eda: '2' });
  // Kutusu boşaltılır, menü açıkken geri de seçilebilir.
  const kalan = kutu(secim, osman.id, t).people;
  assert.deepEqual([kalan, kutu(kalan, osman.id, t).people], [[eda.id], [osman.id, eda.id]]);
  assert.deepEqual([satirlar(bak(t, { people: 'me' })), gorunen(t, chosen('me', t.me))], [{ deniz: '' }, 'deniz ahmet eda']);
  assert.deepEqual(kutu('me', ahmet.id, t).people, [deniz.id, ahmet.id]);
  // Açık işi olanların hepsi seçilince bütün ekip saklanır, sonradan iş alan da görünür.
  assert.deepEqual([kutu([ahmet.id, eda.id], 'none', t).people, kutu([osman.id, ahmet.id, eda.id], 'none', t).people], [null, null]);
  assert.deepEqual(kutu(null, ahmet.id, t).people, [eda.id, 'none']);
});

test('kimlik doğrulanamazsa kimse “ben” olmaz, Bana özel projeyi göstermez', () => {
  const t = ekip(ornekIsler(), { ben: null }), v = bak(t, { people: 'me' });
  assert.equal(t.me, null);
  assert.deepEqual([v.groups, v.issues, v.late, v.undated], [[], [], 0, 0]);
  assert.equal(nolar(bak(t)).length, 10);
});

test('üye listesi okunamazsa yalnız ben ve atananlar bilinir, tanınmayan etiket kişi olmaz', () => {
  const t = ekip([ornekIs(1, 'İş', '2026-12-01', '2026-12-30', [eda], '@ahmet @deniz')], { uye: null });
  assert.deepEqual(t.people.map((p) => p.username), ['deniz', 'eda']);
  assert.deepEqual(satirlar(bak(t)), { deniz: '@1', eda: '1' });
});

test('Bana özel önceki seçimi saklar, Kişiler menüsüyle aynı kümeyi kullanır', () => {
  const t = ornek(), me = t.me;
  let s = kutu('me', ahmet.id, t);
  assert.deepEqual(s.people, [deniz.id, ahmet.id]);
  assert.equal(isMine(s.people, me), false, 'başkası eklenince vurgu kalkar');
  s = toggleMine(s, me);
  assert.deepEqual([chosen(s.people, me), isMine(s.people, me)], [[deniz.id], true]);
  s = toggleMine(s, me);
  assert.deepEqual(s.people, [deniz.id, ahmet.id], 'iki kişilik seçim geri gelir');
  s = kutu(s.people, ahmet.id, t);
  assert.ok(isMine(s.people, me), 'menüden yalnız ben seçilince de Bana özel açıktır');
  assert.equal(toggleMine(s, me).people, null, 'saklanan küme yoksa bütün ekip gelir');
  assert.equal(toggleMine({ people: 'me', before: null }, me).people, null);
  assert.equal(toggleMine({ people: 'me', before: [deniz.id] }, me).people, null);
});

test('yorumda anılan ekip sırasına girer, ekipten ayrılanın eski kaydı görünmez', () => {
  const adlar = namesOf(uyeler), is = toTeamIssue(ham(ornekIs(1, 'İş', '2026-12-01', '2026-12-05', [eda], '@osman')), '', adlar);
  assert.deepEqual(withSaid(is, [eda.id, 999, deniz.id, osman.id], adlar).mentioned, [deniz.id, osman.id]);
  assert.equal(withSaid(is, [], adlar), is);
});

test('saklanan seçim okunur, bozuk alanın yerine ilk açılıştaki geçer', () => {
  const secim = { view: 'list', people: [102, 'none'], before: 'me', days: 56, undated: true, order: 'name', mentions: false };
  assert.deepEqual(readChoice(secim), secim);
  for (const x of [undefined, null, 'x', 3, [], { view: 'x', people: ['ben'], before: 5, days: '21', undated: 'evet', order: 'geciken', mentions: 'hayır' }]) assert.deepEqual(readChoice(x), START_CHOICE);
  // 1.6.2’nin sakladığı seçimde sıra ve etiketlenenler yoktur: öbürleri durur, bu ikisi başlangıçtaki gibi gelir.
  const { order: _, mentions: __, ...eski } = secim;
  assert.deepEqual(readChoice(eski), { ...secim, order: 'most', mentions: true });
  // Fareyle seçilen ara ölçek de saklanır, uçların dışındaki okunmaz.
  assert.deepEqual([7, 17, 182, 6, 183, 21.5, NaN].map((days) => readChoice({ days }).days), [7, 17, 182, 21, 21, 21, 21]);
  assert.deepEqual(readChoice({ people: null }).people, null, 'bütün ekip de bir seçimdir');
});

test('kişi kutuları: hepsi seçilince “bütün ekip” saklanır, hiçbiri kalmayabilir', () => {
  const t = ornek();
  const biri = kutu(null, eda.id, t).people;
  assert.deepEqual(biri, [deniz.id, ahmet.id, osman.id, 'none']);
  assert.equal(kutu(biri, eda.id, t).people, null);
  assert.deepEqual(kutu([eda.id], eda.id, t).people, []);
  assert.deepEqual(bak(t, { people: [] }).issues, []);
  assert.deepEqual(satirlar(bak(t, { people: ['none'] })), { atanmamış: '75' });
  assert.deepEqual(keepKnown([999, ahmet.id], t), [ahmet.id]);
  assert.equal(keepKnown([999], t), null);
  assert.deepEqual([keepKnown('me', t), keepKnown(null, t), keepKnown([], t)], ['me', null, []]);
});

test('S3 etiketi iş türü olarak okunur, öbür etiketler karışmaz', () => {
  assert.equal(kindOf(['S1_Donanım', 'S2_Kart', 'S3_Yazılım_Geliştirme', 'öncelik::yüksek']), 'Yazılım Geliştirme');
  assert.deepEqual(['S3::Test', 'S3: Test', 's3-Test', 'S3 / Test', 'S3 Test'].map((l) => kindOf([l])), ['Test', 'Test', 'Test', 'Test', 'Test']);
  assert.equal(kindOf(['S3_Test', 'S3_Rapor']), 'Test, Rapor');
  assert.deepEqual([[], ['S30_Test'], ['S3'], ['S3_'], ['DS3_Test'], ['STM32']].map(kindOf), ['', '', '', '', '', '']);
});

test('Atanmamış yalnız kapsama giren işi varsa sondadır, süzgeçte işi kalmayan kişi boş satırla durur', () => {
  const v = bak(ornek(), { text: '#71' });
  assert.deepEqual(satirlar(v), { deniz: '', ahmet: '', osman: '', eda: '71' });
  assert.deepEqual(satirlar(bak(ornek(), { people: [osman.id, 'none'], late: true })), { osman: '' });
});

test('arama numarayı ve başlığı bulur, süzgeçler birlikte çalışır', () => {
  const isler = ornekIsler();
  isler[0]!.labels = ['öncelik::yüksek', 'Rapor'];
  isler[6]!.labels = ['Rapor'];
  const t = ekip([...isler, ornekIs(470, 'Yeni 47 kayıt', '2026-12-20', '2027-01-20', [ahmet])], { yorumlar: ornekYorumlar() });
  assert.deepEqual(nolar(bak(t, { text: '#47' })), [47], 'numara varsa yalnız o');
  assert.deepEqual(nolar(bak(t, { text: '47' })), [47, 470]);
  assert.deepEqual(nolar(bak(t, { text: '#4' })), [47, 49, 42, 470], 'yazılırken aynı rakamla başlayanlar');
  assert.deepEqual(nolar(bak(t, { text: 'ÖLÇÜM rapor' })), [47]);
  assert.deepEqual(nolar(bak(t, { text: 'olcum' })), [47]);
  assert.deepEqual(nolar(bak(t, { text: 'olmayan' })), []);
  assert.deepEqual(labelsOf(t), ['öncelik::yüksek', 'Rapor']);
  const v = bak(t, { label: 'Rapor' });
  assert.deepEqual([nolar(v), v.undated], [[47], 1]);
  assert.deepEqual(nolar(bak(t, { label: 'Rapor', undated: true })), [47, 61]);
  assert.deepEqual(nolar(bak(t, { late: true, undated: true })), [47, 71]);
  assert.equal(bak(t, { late: true }).undated, 0);
});

const sira = (v: TeamView) => v.groups.map((g) => g.person?.username ?? 'atanmamış').join(' ');

test('kişi sırası: en çok işi olan önce, eşitlikte Türkçe ada göre; Önce ben yalnız kullanıcıyı öne alır', () => {
  const [cagla, cem, isik, irem, sule] = [['çağla', 'Çağla'], ['cem', 'Cem'], ['isik', 'Işık'], ['irem', 'İrem'], ['sule', 'Şule']].map(([username, name], i): OrnekKisi => ({ id: 201 + i, username: username!, name: name!, avatar_url: null })) as [OrnekKisi, OrnekKisi, OrnekKisi, OrnekKisi, OrnekKisi];
  let no = 0;
  const is = (...kime: OrnekKisi[]) => ornekIs(++no, `İş ${no}`, '2026-12-01', '2026-12-30', kime);
  // Kullanıcı Şule’dir. Atanmamış iş herkesten çoktur, yine sondadır.
  const t = ekip([is(isik), is(irem), is(cem), is(cagla), is(sule), is(cem), ...Array.from({ length: 5 }, () => is())], { ben: sule, uye: [sule, irem, isik, cagla, cem] });
  assert.equal(sira(bak(t)), 'cem çağla isik irem sule atanmamış', 'kullanıcı kendiliğinden öne gelmez');
  assert.equal(sira(bak(t, { order: 'name' })), 'cem çağla isik irem sule atanmamış');
  assert.equal(sira(bak(t, { order: 'me' })), 'sule cem çağla isik irem atanmamış');
  // Kişi seçimi sırayı, sıra da kişi seçimini değiştirmez.
  const ucu = [irem.id, cem.id, sule.id];
  assert.deepEqual([sira(bak(t, { people: ucu })), sira(bak(t, { people: ucu, order: 'me' }))], ['cem irem sule', 'sule cem irem']);
  assert.equal(sira(bak(t, { people: [irem.id, cem.id], order: 'me' })), 'cem irem', 'seçilmemişse Önce ben onu getirmez');
  assert.equal(sira(bak(ekip([is(cem)], { ben: sule }), { order: 'me' })), 'cem', 'görünür işi yoksa da getirmez');
  assert.equal(sira(bak(t, { people: 'me', order: 'name' })), 'sule');
  const kimliksiz = ekip([is(isik), is(cem)], { ben: null, uye: [sule, isik, cem] });
  assert.equal(sira(bak(kimliksiz, { order: 'me' })), 'cem isik');
});

test('sıradaki iş sayısı süzgeçlerden geçen farklı işlerdir, Kişiler menüsü de aynı sırayı alır', () => {
  const t = ornek(), menu = (f: Partial<TeamFilter> = {}) => inOrder(visiblePeople(t, chosen(f.people ?? null, t.me), f.mentions ?? true), bak(t, f).counts, f.order ?? 'most', t.me).map((p) => p.username).join(' ');
  const hepsi = (f: Partial<TeamFilter>) => { const cizelge = sira(bak(t, f)).replace(/ ?atanmamış/, ''); assert.equal(menu(f), cizelge, JSON.stringify(f)); return cizelge; };
  assert.equal(hepsi({}), 'deniz ahmet eda osman');
  assert.deepEqual(Object.fromEntries(bak(t).counts), { 101: 6, 102: 3, 103: 3, 104: 3, none: 1 }, 'atanan ve anılan aynı kişi bir kez sayılır');
  // Tarihsizler açılınca Deniz 7, Ahmet ve Osman 4, Eda 3.
  assert.equal(hepsi({ undated: true }), 'deniz ahmet osman eda');
  assert.equal(hepsi({ text: '#71' }), 'eda ahmet deniz osman');
  assert.equal(hepsi({ late: true }), 'ahmet deniz eda osman');
  assert.equal(hepsi({ late: true, order: 'me' }), 'deniz ahmet eda osman');
  // Menüde seçili olmayanlar da durur; seçim değişince adlar yer değiştirmez.
  assert.equal(menu({ people: [eda.id, osman.id] }), 'deniz ahmet eda osman');
  assert.equal(sira(bak(t, { people: [osman.id, eda.id] })), 'eda osman');
  assert.deepEqual(nolar(bak(t, { order: 'name' })), nolar(bak(t)), 'Tüm işler son tarih sırasında kalır');
});

test('etiketlenenler kapalıyken iş yalnız atandığı kişidedir, sahipsiz iş Atanmamış’a geçer', () => {
  const t = ornek(), kapali = (f: Partial<TeamFilter> = {}) => bak(t, { mentions: false, ...f });
  // #56 Eda’nındır ve onda kalır, yorumunda anılan Deniz’den düşer. #38 ile #2 kimseye atanmamıştır.
  assert.deepEqual(satirlar(kapali()), { deniz: '47 52 1', ahmet: '49', osman: '42', eda: '71 56', atanmamış: '38 2 75' });
  assert.equal(sira(kapali()), 'deniz eda ahmet osman atanmamış');
  assert.deepEqual([nolar(kapali()), kapali().late, kapali().undated], [nolar(bak(t)), 2, 2], 'bütün ekipte hiçbir iş kaybolmaz');
  // Bana özel, sayılar ve tarihsizler aynı kurala uyar.
  const benim = kapali({ people: 'me' });
  assert.deepEqual([nolar(benim), benim.late, benim.undated, benim.groups[0]!.lines.some((l) => l.mention)], [[47, 52, 1], 1, 0, false]);
  assert.deepEqual(nolar(kapali({ people: [ahmet.id, osman.id], undated: true })), [49, 42, 67]);
  assert.deepEqual(nolar(kapali({ people: ['none'] })), [38, 2, 75]);
});

test('etiketlenenler kapanınca seçili kişi menüde kalır ve seçimden çıkarılabilir', () => {
  const t = ekip([ornekIs(1, 'İş', '2026-12-01', '2026-12-30', [ahmet], '@osman'), ornekIs(2, 'Öbür iş', '2026-12-01', '2026-12-30', [eda])]);
  assert.deepEqual([gorunen(t), gorunen(t, null, false), gorunen(t, [osman.id, eda.id], false)], ['ahmet osman eda', 'ahmet eda', 'ahmet osman eda']);
  const secim = [osman.id, eda.id];
  assert.deepEqual(satirlar(bak(t, { people: secim, mentions: false })), { osman: '', eda: '2' });
  assert.deepEqual(kutu(secim, osman.id, t, false).people, [eda.id]);
  // Atananların hepsi seçiliyse bütün ekip saklanır. Etiketlenenler açıkken aynı seçim bütün ekip değildir.
  assert.deepEqual([kutu([ahmet.id, eda.id], 'none', t, false).people, kutu([ahmet.id, eda.id], 'none', t).people], [null, [ahmet.id, eda.id, 'none']]);
});
