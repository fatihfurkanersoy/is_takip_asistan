import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absorb, forget, knownIssues, linkedIssues, offeredIssues, parseAddress, parseIssue, splitTitle, stepsFrom, unplaced, workIssues, type RawIssue, type RawMerge, type RawPush, type Reading } from '../../src/core/gitlab.ts';
import { applyChanges, type State } from '../../src/core/model.ts';
import { offers } from '../../src/core/plan.ts';
import { projectStatus } from '../../src/core/status.ts';
import { an, baglam, bul, gun, ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const iso = (day: string, saat = '09:00') => new Date(an(day, saat)).toISOString();
/** Örnek görevlerin bağlı olduğu sunucu. */
const SUNUCU = 'https://gitlab.ornek';
const isKaydi = (iid: number, title: string, ek: Partial<RawIssue> = {}): RawIssue => ({
  project_id: 7, iid, title, description: null, state: 'opened', labels: [], milestone: null, due_date: null, closed_at: null,
  created_at: iso(gun(-10)), updated_at: iso(gun(-1)),
  web_url: `${SUNUCU}/ekip/isler/-/issues/${iid}`, references: { full: `ekip/isler#${iid}` },
  time_stats: { time_estimate: 0, total_time_spent: 0 }, ...ek,
});
const birlesen = (id: number, title: string, path: string, ek: Partial<RawMerge> = {}): RawMerge => ({
  id, title, description: null, merged_at: iso(PZT, '09:40'), source_branch: 'dal', web_url: `${SUNUCU}/${path}/-/merge_requests/${id}`,
  references: { full: `${path}!${id}` }, ...ek,
});
const gonderim = (path: string, commit_title: string, ek: Partial<RawPush> = {}): RawPush => ({
  path, created_at: iso(PZT, '09:45'), push_data: { commit_count: 1, ref: 'main', ref_type: 'branch', commit_title }, ...ek,
});
const bos: Reading = { server: SUNUCU, project: 'ekip/isler', issues: [], linked: [], unsure: [], merges: [], pushes: [] };
const oku = (s: State, r: Partial<Reading>, saat = '09:50') => applyChanges(s, absorb(s, { ...bos, ...r }, baglam(PZT, saat)));
const oneriler = (s: State) => Object.values(s.suggestions).filter((x) => x.state === 'open');

test('atanan iş onay bekleyen öneri olur, kendiliğinden göreve dönüşmez', () => {
  const s0 = ornek();
  const s = oku(s0, { issues: [isKaydi(300, 'Motor ECU — Termokapül okuma', { milestone: { title: 'Sürüm 2.4', due_date: gun(4) } })] });
  assert.equal(Object.keys(s.tasks).length, Object.keys(s0.tasks).length);
  const [o] = oneriler(s);
  assert.deepEqual(
    [o!.kind, o!.source, o!.title, o!.projectId, o!.due, o!.reason, o!.link?.iid, o!.link?.project],
    ['task', 'gitlab', 'Termokapül okuma', projeId(s, 'Motor ECU'), gun(4), '#300 · Sürüm 2.4', 300, 'ekip/isler']);
});

test('zaten bağlı olan iş yeniden önerilmez, GitLab bilgisi güncellenir', () => {
  const s0 = ornek(), rapor = bul(s0, 'Dünkü testin raporunu yaz');
  assert.deepEqual(linkedIssues(s0, 'https://gitlab.ornek'), new Map([['ekip/isler', [142, 187, 205, 212]]]));
  assert.deepEqual(linkedIssues(s0, 'https://baska.test'), new Map());
  const s = oku(s0, { issues: [isKaydi(142, 'Motor ECU — Rapor', { time_stats: { time_estimate: 28800, total_time_spent: 7200 } })] });
  assert.deepEqual(oneriler(s), []);
  assert.deepEqual([s.tasks[rapor.id]!.link!.spent, s.tasks[rapor.id]!.link!.estimate, s.tasks[rapor.id]!.title], [7200, 28800, rapor.title]);
});

test('elle yazılmış aynı işlere sırayla bağlanır: her işe bir görev, her göreve bir iş', () => {
  const s0 = ornek(), motor = projeId(s0, 'Motor ECU'), batarya = projeId(s0, 'Batarya');
  const yaz = (title: string, projectId: string | null, ek = {}) => ({ type: 'task.add', title, projectId, ...ek }) as const;
  let s = sirala(s0, yaz('Kart çiz', motor, { due: gun(2) }), yaz('kart-ÇİZ', motor), yaz('Kart çiz', batarya), yaz('Kart çiz', null), yaz('Bitmiş kart', motor), yaz('Şema', motor));
  s = sirala(s, { type: 'task.done', id: bul(s, 'Bitmiş kart').id, done: true });
  const isler = [
    isKaydi(301, 'Motor ECU — Kart çiz', { due_date: gun(5) }), isKaydi(302, 'Motor ECU — Kart çiz', { due_date: gun(6) }), isKaydi(303, 'Motor ECU — Kart çiz'),
    isKaydi(304, 'Kart çiz'), isKaydi(305, 'Motor ECU — Bitmiş kart'), isKaydi(306, 'Telemetri — Şema'),
  ];
  const sonra = oku(s, { issues: isler }), yeniler = Object.values(sonra.tasks).filter((t) => !s0.tasks[t.id]);
  assert.deepEqual(yeniler.map((t) => [t.title, t.link?.iid ?? null, t.due]), [
    ['Kart çiz', 301, gun(2)], ['kart-ÇİZ', 302, gun(6)], ['Kart çiz', null, null], ['Kart çiz', 304, null], ['Bitmiş kart', null, null], ['Şema', null, null],
  ], 'görevler eklendikleri sırayla bağlanır, öbür projenin görevi ve bitmiş görev bağlanmaz');
  assert.deepEqual(oneriler(sonra).map((o) => o.link!.iid), [303, 305, 306], 'karşılığı kalmayan iş önerilir');
  const bir = Object.values(oku(sonra, { issues: isler }).tasks);
  assert.deepEqual(bir.map((t) => t.link?.iid), Object.values(sonra.tasks).map((t) => t.link?.iid), 'ikinci okuma bağları değiştirmez');
});

test('hakkında karar verilemeyen işin önerisi olduğu gibi durur, göreve de bağlanmaz', () => {
  const isler = [isKaydi(1, 'Açık öneri'), isKaydi(2, 'Geçilen'), isKaydi(3, 'Alınan'), isKaydi(4, 'Kapanan')], s0 = oku(ornek(), { issues: isler });
  const [, gecilen, alinan] = isler.map((i) => `gl:is:ekip/isler#${i.iid}`);
  const s = sirala(s0, { type: 'suggestion.skip', id: gecilen! }, { type: 'suggestion.take', id: alinan! }, { type: 'task.add', title: 'Açık öneri', projectId: null });
  assert.deepEqual(offeredIssues(s, SUNUCU, 'Ekip/Isler'), [1, 2, 3, 4]);
  const sonra = oku(s, { unsure: [1, 2, 3, 77] });
  assert.deepEqual(Object.values(sonra.suggestions).map((x) => [x.link!.iid, x.state]), [[1, 'open'], [2, 'skipped'], [3, 'taken']], 'yalnız gerçekten görünmeyen düşer, bilinmeyen iş öneriye dönüşmez');
  assert.deepEqual([sonra.suggestions['gl:is:ekip/isler#1'], sonra.tasks], [s.suggestions['gl:is:ekip/isler#1'], s.tasks]);
  // Sunucu kendini başka adla yazıyor olabilir. Öneriler onun verdiği adı taşır.
  const ad = { server: 'http://10.0.0.5', unsure: [1, 2, 3] };
  assert.deepEqual([offeredIssues(s, ad.server, 'ekip/isler'), Object.keys(oku(s, ad).suggestions).length], [[1, 2, 3, 4], 3]);
  // Başka projeye geçildiyse aynı numara öncekini korumaz.
  assert.deepEqual([offeredIssues(s, SUNUCU, 'ekip/baska'), Object.keys(oku(s, { project: 'ekip/baska', unsure: [1, 2, 3] }).suggestions)], [[], []]);
});

test('proje; ayarlı etiket, depo adı ya da başlığın önündeki addan bulunur', () => {
  const s0 = ornek(), batarya = projeId(s0, 'Batarya'), motor = projeId(s0, 'Motor ECU'), telemetri = projeId(s0, 'Telemetri');
  const s1 = sirala(s0, { type: 'project.edit', id: batarya, labels: ['PRJ-Y'], repos: ['gomulu/bms-yazilim'] });
  const bagli = (title: string, labels: string[] = []) => oneriler(oku(s1, { issues: [isKaydi(1, title, { labels })] }))[0]!.projectId;
  assert.equal(bagli('Hücre dengeleme', ['takım::gömülü', 'prj-y', 'hata']), batarya);
  assert.equal(bagli('bms-yazilim: Hücre dengeleme'), batarya);
  assert.equal(bagli('Kalibrasyon', ['proje::motor-ecu']), motor);
  assert.equal(bagli('[Telemetri] Paket boyu'), telemetri);
  assert.equal(bagli('Genel toplantı notu', ['belge']), null);
  assert.equal(bagli('İki projeli iş', ['prj-y', 'proje::motor-ecu']), batarya, 'elle ayarlanan etiket ada göre önceliklidir');
  assert.equal(bagli('İki projeli iş', ['motor ecu', 'telemetri']), null, 'belirsizse seçim kullanıcıda');
  assert.equal(bagli('Motor ECU — Telemetri kartıyla deneme', ['prj-y', 'telemetri']), motor, 'başlıktaki ad etiketlerden önce gelir');
});

test('başlıktaki proje adı yalnız eşleşince atılır', () => {
  assert.deepEqual(splitTitle('X — Termokapül okuma'), { prefix: 'X', rest: 'Termokapül okuma' });
  assert.deepEqual(splitTitle('X: okuma'), { prefix: 'X', rest: 'okuma' });
  assert.deepEqual(splitTitle('Düz başlık'), { prefix: null, rest: 'Düz başlık' });
  assert.deepEqual(splitTitle('Alt-sistem onarımı'), { prefix: null, rest: 'Alt-sistem onarımı' });
  const baslik = (t: string) => oneriler(oku(ornek(), { issues: [isKaydi(1, t)] }))[0]!.title;
  assert.equal(baslik('Batarya - hücre dengeleme'), 'Hücre dengeleme');
  assert.equal(baslik('CAN — hata sayacı'), 'CAN — hata sayacı');
});

test('açıklamadaki maddeler ve kısa satırlar alt adım olur', () => {
  const adimlar = (metin: string | null) => stepsFrom(metin, baglam()).map((g) => [g.title, g.items.map((x) => [x.title, !!x.doneAt])]);
  assert.deepEqual(adimlar('Giriş cümlesi.\n\n## Hazırlık\n- [x] Düzeneği **kur**\n- [ ] [Probu](https://a.b/c) kalibre et\n\n## Ölçüm\n1. 20 A ölç\n2. `40 A` ölç'), [
    ['Hazırlık', [['Düzeneği kur', true], ['Probu kalibre et', false]]], ['Ölçüm', [['20 A ölç', false], ['40 A ölç', false]]],
  ]);
  assert.deepEqual(adimlar('Sensörü bağla\nDeğeri oku\nSonucu kaydet'), [['Adımlar', [['Sensörü bağla', false], ['Değeri oku', false], ['Sonucu kaydet', false]]]]);
  assert.deepEqual(adimlar('Tek satırlık açıklama'), []);
  assert.deepEqual(adimlar(null), []);
  assert.deepEqual(adimlar('Uzun bir paragraf. '.repeat(20) + '\nİkinci satır'), []);
  assert.equal(stepsFrom(Array.from({ length: 60 }, (_, i) => `- madde ${i}`).join('\n'), baglam())[0]!.items.length, 20);
});

test('en son değişen iş ilk önerilir, uzun süredir dokunulmayanlar ayrı durur', () => {
  const is = (iid: number, acilis: number, degisme: number, ek: Partial<RawIssue> = {}) => isKaydi(iid, `İş ${iid}`, { created_at: iso(gun(acilis)), updated_at: iso(gun(degisme)), ...ek });
  const s = oku(ornek(), {
    issues: [
      is(1, -400, -380, { due_date: gun(-370) }), is(12, -300, -1), is(206, -90, -90, { milestone: { title: 'Sürüm', due_date: gun(5) } }),
      is(40, -200, -95, { due_date: gun(-60) }), is(310, -10, 0), is(322, 0, 0), is(318, -3, -3),
    ],
  });
  const { fresh, old } = offers(s, PZT), no = (l: typeof fresh) => l.map((x) => x.link!.iid);
  assert.deepEqual(no(fresh), [322, 310, 12, 318, 206], 'yeni değişen önce, aynı gün değişenlerde yeni açılan önce, son günü yakın olan da görünür');
  assert.deepEqual(no(old), [40, 1]);
});

test('öneri sırası projesi belli olsun olmasın aynıdır, raftaki projeninki görünmez', () => {
  const s0 = ornek(), telemetri = projeId(s0, 'Telemetri');
  const s = oku(s0, {
    issues: [
      isKaydi(1, 'Batarya — Hücre dengeleme', { updated_at: iso(gun(-5)) }), isKaydi(2, 'Bilinmeyen — Yeni iş', { updated_at: iso(PZT) }),
      isKaydi(3, 'Telemetri — Paket boyu', { updated_at: iso(PZT) }),
    ],
  });
  const rafta = sirala(s, { type: 'project.archive', id: telemetri, archived: true });
  assert.deepEqual(offers(rafta, PZT).fresh.map((x) => x.title), ['Bilinmeyen — Yeni iş', 'Hücre dengeleme']);
  // 1.1.0’ın kaydettiği önerilerde tarih yoktur, ilk okumaya kadar öne çıkmazlar.
  const eski = applyChanges(s, Object.values(s.suggestions).map((x) => ({ t: 'suggestions' as const, id: x.id, b: { link: x.link }, a: { link: { ...x.link!, at: undefined as never } } })));
  assert.deepEqual([offers(eski, PZT).fresh.length, offers(eski, PZT).old.length], [0, 3]);
});

test('geçilen ya da eklenen öneri aynı iş için geri gelmez', () => {
  const kayit = { issues: [isKaydi(300, 'Batarya — Hücre dengeleme'), isKaydi(301, 'Batarya — Soğutma')] };
  const s1 = oku(ornek(), kayit), [a, b] = oneriler(s1);
  const s2 = sirala(s1, { type: 'suggestion.skip', id: a!.id }, { type: 'suggestion.take', id: b!.id });
  const eklenen = bul(s2, 'Soğutma');
  assert.equal(eklenen.link!.iid, 301);
  assert.deepEqual(oneriler(oku(s2, kayit)), []);
  const s3 = sirala(s2, { type: 'task.remove', id: eklenen.id });
  assert.deepEqual(oneriler(oku(s3, kayit)), [], 'silinen iş yeniden önerilmez');
});

test('artık bana atanmayan işin bekleyen önerisi kalkar', () => {
  const s = oku(ornek(), { issues: [isKaydi(300, 'Batarya — Hücre dengeleme')] });
  assert.equal(oneriler(s).length, 1);
  assert.deepEqual(Object.values(oku(s, {}).suggestions), []);
});

test('başlık ya da teslim değişince bekleyen öneri de değişir', () => {
  const s = oku(ornek(), { issues: [isKaydi(300, 'Batarya — Eski ad')] });
  const [o] = oneriler(oku(s, { issues: [isKaydi(300, 'Batarya — Yeni ad', { due_date: gun(2) })] }));
  assert.deepEqual([o!.title, o!.due], ['Yeni ad', gun(2)]);
  const ayni = oku(s, { issues: [isKaydi(300, 'Batarya — Eski ad')] });
  assert.equal(ayni.suggestions, s.suggestions, 'değişiklik yoksa hiçbir şey yazılmaz');
});

test('GitLab’da kapanan iş yalnız sorulur, yerelde kendiliğinden bitmez', () => {
  const s0 = ornek(), rapor = bul(s0, 'Dünkü testin raporunu yaz'), kapali = isKaydi(142, 'x', { state: 'closed', closed_at: iso(PZT, '09:30') });
  const s1 = oku(s0, { linked: [kapali] });
  assert.equal(s1.tasks[rapor.id]!.doneAt, null);
  const [o] = oneriler(s1);
  assert.deepEqual([o!.kind, o!.taskId, o!.reason], ['done', rapor.id, 'GitLab’da kapatıldı']);
  assert.ok(sirala(s1, { type: 'suggestion.take', id: o!.id }).tasks[rapor.id]!.doneAt);
  const s2 = sirala(s1, { type: 'suggestion.skip', id: o!.id });
  assert.deepEqual(oneriler(oku(s2, { linked: [kapali] })), [], 'geçilen soru yeniden sorulmaz');
  const s3 = oku(s1, { linked: [isKaydi(142, 'x')] });
  assert.deepEqual(oneriler(s3), [], 'yeniden açılan işin sorusu kalkar');
  assert.equal(oneriler(oku(s2, { linked: [{ ...kapali, closed_at: iso(gun(1)) }] })).length, 1, 'ikinci kapanış ayrıca sorulur');
});

test('yerelde biten iş için soru sorulmaz ve yerel bitiş değişmez', () => {
  const s0 = ornek(), rapor = bul(s0, 'Dünkü testin raporunu yaz');
  const s1 = sirala(s0, { type: 'task.done', id: rapor.id, done: true });
  const s2 = oku(s1, { linked: [isKaydi(142, 'x')], merges: [birlesen(5, 'Rapor #142', 'ekip/isler')] });
  assert.deepEqual(oneriler(s2), []);
  assert.ok(s2.tasks[rapor.id]!.doneAt);
});

test('iş numarasını anan birleştirme bitti mi diye sorar', () => {
  const s0 = ornek(), test40 = bul(s0, '40 A koruma testini yap');
  const soru = (m: Partial<RawMerge>) => oneriler(oku(s0, { merges: [birlesen(9, 'Koruma eşiği', 'gomulu/bms', m)] })).map((o) => [o.taskId, o.reason]);
  const beklenen = [[test40.id, 'GitLab’da birleştirildi']];
  assert.deepEqual(soru({ description: 'Closes ekip/isler#187' }), beklenen);
  assert.deepEqual(soru({ description: `bkz. ${SUNUCU}/ekip/isler/-/issues/187` }), beklenen);
  assert.deepEqual(soru({ title: 'isler#187 koruma eşiği' }), beklenen);
  assert.deepEqual(soru({ description: 'Closes #187' }), [], 'başka depodaki #187 aynı iş değildir');
  assert.deepEqual(soru({ description: 'ekip/isler#1870' }), []);
  assert.deepEqual(soru({ merged_at: null, description: 'ekip/isler#187' }), []);
});

test('gönderim ve birleştirme proje kartında ayrı satırdır, kullanıcının cümlesi kalır', () => {
  const s0 = ornek(), motor = projeId(s0, 'Motor ECU');
  const s1 = sirala(s0, { type: 'project.edit', id: motor, repos: ['gomulu/ecu'] });
  const s = oku(s1, {
    pushes: [gonderim('gomulu/ecu', 'CAN filtresini düzelt', { push_data: { commit_count: 2, ref: 'main', ref_type: 'branch', commit_title: 'CAN filtresini düzelt' } }),
      gonderim('gomulu/ecu', 'Eski gönderim', { created_at: iso(PZT, '09:20') }), gonderim('baska/depo', 'İlgisiz')],
    merges: [birlesen(4, 'Sayaç düzeltmesi', 'gomulu/ecu', { merged_at: iso(PZT, '09:15') })],
  });
  const d = projectStatus(s, motor, an(PZT, '09:50'));
  assert.equal(d.text, 'Paket kaybı %3’ten %1’e düştü.');
  assert.deepEqual([d.aside!.kind, d.aside!.text], ['push', '3 commit → CAN filtresini düzelt']);
  assert.deepEqual(Object.values(s.activities).map((x) => x.kind).sort(), ['merge', 'push']);
  assert.equal(oku(s, {}).activities, s.activities, 'yeni hareket yoksa eskisi kalır');
});

test('teslim, kullanıcı elle değiştirmediyse GitLab’ı izler', () => {
  const s1 = oku(ornek(), { issues: [isKaydi(300, 'Batarya — Hücre dengeleme', { due_date: gun(2) })] });
  const s2 = sirala(s1, { type: 'suggestion.take', id: oneriler(s1)[0]!.id }), is = bul(s2, 'Hücre dengeleme');
  const yeni = { issues: [isKaydi(300, 'Batarya — Hücre dengeleme', { due_date: gun(9) })] };
  assert.equal(oku(s2, yeni).tasks[is.id]!.due, gun(9));
  assert.equal(oku(sirala(s2, { type: 'task.edit', id: is.id, title: 'Yeni adı', due: gun(2) }), yeni).tasks[is.id]!.due, gun(9), 'başka alanı düzenlemek tarihi kullanıcının yapmaz');
  const s3 = sirala(s2, { type: 'task.edit', id: is.id, due: gun(1) });
  assert.equal(oku(s3, yeni).tasks[is.id]!.due, gun(1));
});

test('Asistan’da belirlenen ya da kaldırılan son günü GitLab okuması değiştirmez, adı aynı işe bağlanınca da geri gelmez', () => {
  const ev = { url: SUNUCU, project: 'ekip/isler' }, link = parseIssue('#300', ornek(), ev)!, okunan = { issues: [isKaydi(300, 'Batarya — Hücre dengeleme', { due_date: gun(2) })] };
  const ekle = (ek: object) => { const s = sirala(ornek(), { type: 'task.add', title: 'Yeni görev', projectId: null, ...ek }); return { s, id: bul(s, 'Yeni görev').id }; };
  for (const due of [null, gun(0), gun(5)]) {
    const { s, id } = ekle({ link, due }), t = oku(s, okunan).tasks[id]!;
    assert.deepEqual([t.due, t.link!.due], [due, gun(2)], 'işin bilgisi yenilenir, görevin tarihi durur');
    // Teslimi bugün olan işin görevi de bugün biter. Teslim sonradan kayınca görev onunla gitmez.
    const sonra = oku(oku(s, { issues: [isKaydi(300, 'Batarya — Hücre dengeleme', { due_date: due })] }), { issues: [isKaydi(300, 'Batarya — Hücre dengeleme', { due_date: gun(9) })] });
    assert.equal(sonra.tasks[id]!.due, due);
  }
  // Son günü hiç sorulmamış görev, elle bağlanan işin teslimini eskisi gibi alır. Sonradan kaldırılırsa o da geri gelmez.
  const { s, id } = ekle({ link }), alan = oku(s, okunan);
  assert.equal(alan.tasks[id]!.due, gun(2));
  assert.equal(oku(sirala(alan, { type: 'task.edit', id, due: null }), { issues: [isKaydi(300, 'Batarya — Hücre dengeleme', { due_date: gun(3) })] }).tasks[id]!.due, null);
  // Önerilecek işle aynı adı taşıyan görev o işe bağlanır, kaldırılan tarihi yine boş kalır.
  const s0 = ornek(), projectId = projeId(s0, 'Batarya'), ayni = (ek: object) => bul(oku(sirala(s0, { type: 'task.add', title: 'Hücre dengeleme', projectId, ...ek }), okunan), 'Hücre dengeleme');
  assert.deepEqual([{ due: null }, {}].map(ayni).map((t) => [t.link?.iid, t.due]), [[300, null], [300, gun(2)]]);
});

test('bağlantı kesilince öneri ve hareketler gider, görevler kalır', () => {
  const s0 = ornek(), motor = projeId(s0, 'Motor ECU');
  const s1 = oku(yap(s0, { type: 'project.edit', id: motor, repos: ['ecu'] }).state, { issues: [isKaydi(300, 'Yeni iş')], pushes: [gonderim('gomulu/ecu', 'x')] });
  const s2 = applyChanges(s1, forget(s1, 'gitlab'));
  assert.deepEqual([Object.keys(s2.suggestions), Object.keys(s2.activities)], [[], []]);
  assert.deepEqual(s2.tasks, s0.tasks);
});

test('adres kutusuna yapıştırılan her bağlantı biçimi anlaşılır', () => {
  assert.deepEqual(parseAddress('git.sirket.test'), { url: 'https://git.sirket.test', project: null });
  assert.deepEqual(parseAddress(' https://git.test/ekip/isler/-/issues/12?x=1 '), { url: 'https://git.test', project: 'ekip/isler' });
  assert.deepEqual(parseAddress('http://git.test:8080/ekip/alt/isler'), { url: 'http://git.test:8080', project: 'ekip/alt/isler' });
  assert.deepEqual(parseAddress('https://sunucu.test/gitlab/'), { url: 'https://sunucu.test/gitlab', project: null });
  assert.equal(parseAddress('ftp://git.test'), null);
  assert.equal(parseAddress('  '), null);
});

test('projesi elle seçilen işin önündeki ad o projeye bağlanır, sonraki işler doğru projeye düşer', () => {
  const kayit = { issues: [isKaydi(300, 'PRJ-X — Termokapül okuma'), isKaydi(301, 'PRJ-X — Kalibrasyon'), isKaydi(302, 'Adsız iş')] };
  const s1 = oku(ornek(), kayit), motor = projeId(s1, 'Motor ECU');
  const r = yap(s1, { type: 'suggestion.take', id: oneri(300), projectId: motor });
  assert.deepEqual([r.state.tasks[r.created!]!.title, r.state.tasks[r.created!]!.projectId], ['Termokapül okuma', motor]);
  assert.deepEqual(r.state.projects[motor]!.labels, ['PRJ-X']);
  assert.equal(r.notice, 'Eklendi. “PRJ-X” bundan sonra Motor ECU projesi sayılacak');
  // Bekleyen öteki öneri hemen, sonra okunanlar da kendiliğinden doğru projeyi gösterir.
  for (const s2 of [r.state, oku(r.state, kayit)]) {
    const { title, projectId } = s2.suggestions[oneri(301)]!;
    assert.deepEqual([title, projectId], ['Kalibrasyon', motor]);
  }
  assert.equal(r.state.suggestions[oneri(302)]!.projectId, null);
  assert.deepEqual(yap(s1, { type: 'suggestion.take', id: oneri(302), projectId: motor }).state.projects[motor]!.labels, []);
  assert.deepEqual(yap(s1, { type: 'suggestion.take', id: oneri(300) }).state.projects[motor]!.labels, [], 'proje seçilmediyse bir şey öğrenilmez');
});

test('projesi bulunamayan işler başlıklarının önündeki ada göre toplanır', () => {
  const kayit = { issues: [
    isKaydi(300, 'PRJ-X — Termokapül okuma'), isKaydi(301, 'Adsız iş'), isKaydi(302, '[PRJ-Z] Kutu'), isKaydi(303, 'prj-x: Kalibrasyon'), isKaydi(304, 'Motor ECU — Sayaç'), isKaydi(305, 'PRJ-Q — Alınan'),
  ] };
  const s = sirala(oku(ornek(), kayit), { type: 'suggestion.skip', id: oneri(303) }, { type: 'suggestion.take', id: oneri(305), projectId: null });
  assert.deepEqual(unplaced(s), [
    { name: 'PRJ-X', titles: ['Termokapül okuma', 'Kalibrasyon'] }, { name: 'PRJ-Z', titles: ['Kutu'] }, { name: null, titles: ['Adsız iş'] },
  ]);
  assert.deepEqual(unplaced(ornek()), []);
});

test('ad bir kez projeye bağlanınca o adı taşıyan bütün işler yerini bulur', () => {
  const kayit = { issues: [isKaydi(300, 'PRJ-X — Termokapül okuma'), isKaydi(301, 'PRJ-X: Kalibrasyon'), isKaydi(302, 'Adsız iş')] };
  const s0 = sirala(oku(ornek(), kayit), { type: 'suggestion.skip', id: oneri(301) }), motor = projeId(s0, 'Motor ECU'), batarya = projeId(s0, 'Batarya');
  const r = yap(s0, { type: 'project.label', id: motor, label: 'PRJ-X' });
  assert.equal(r.notice, '“PRJ-X” bundan sonra Motor ECU projesi sayılacak');
  const yer = (s: State) => [300, 301].map((iid) => [s.suggestions[oneri(iid)]!.title, s.suggestions[oneri(iid)]!.projectId]);
  for (const s of [r.state, oku(r.state, kayit)]) assert.deepEqual([yer(s), unplaced(s)], [[['Termokapül okuma', motor], ['Kalibrasyon', motor]], [{ name: null, titles: ['Adsız iş'] }]]);
  assert.equal(r.state.suggestions[oneri(301)]!.state, 'skipped', 'geçilen öneri geçilmiş kalır');
  // Ad tek projenindir: ikisinde birden dursa hangisi olduğu yine bilinemezdi.
  const tasinan = yap(r.state, { type: 'project.label', id: batarya, label: 'prj-x' }).state;
  assert.deepEqual([tasinan.projects[motor]!.labels, tasinan.projects[batarya]!.labels], [[], ['prj-x']]);
  assert.throws(() => yap(s0, { type: 'project.label', id: motor, label: ' ' }));
});

test('silinen görevin GitLab işi kendiliğinden önerilmez ama kaybolmaz, geçilenlerde durur', () => {
  const s0 = oku(ornek(), { issues: [isKaydi(300, 'Motor ECU — Termokapül okuma')] }), al = yap(s0, { type: 'suggestion.take', id: oneri(300) }), id = al.created!;
  assert.equal(al.state.suggestions[oneri(300)]!.state, 'taken');
  const s = yap(al.state, { type: 'task.remove', id }).state;
  assert.deepEqual([oneriler(s), offers(s, PZT).skipped.map((x) => x.id)], [[], [oneri(300)]]);
  assert.equal(sirala(al.state, { type: 'task.done', id, done: true }, { type: 'task.remove', id }).suggestions[oneri(300)]!.state, 'taken', 'biten iş bitmiştir');
});

test('işlerin önündeki adla açılan proje bekleyen işlerini hemen alır', () => {
  const s0 = oku(ornek(), { issues: [isKaydi(300, 'PRJ-X — Termokapül okuma'), isKaydi(301, 'Adsız iş')] });
  const r = yap(s0, { type: 'project.add', name: 'prj-x', color: '#84baff', icon: 'chip' });
  assert.deepEqual([r.state.suggestions[oneri(300)]!.projectId, r.state.suggestions[oneri(300)]!.title], [r.created, 'Termokapül okuma']);
  assert.deepEqual([r.state.suggestions[oneri(301)]!.projectId, r.state.projects[r.created!]!.labels, r.notice], [null, [], 'Proje eklendi']);
});

test('elle yazılmış aynı iş varsa öneri çıkmaz, iki kayıt birbirine bağlanır', () => {
  const s0 = ornek(), batarya = projeId(s0, 'Batarya');
  const s1 = sirala(s0, { type: 'task.add', title: 'Hücre dengeleme', projectId: batarya }, { type: 'task.add', title: 'Kalibrasyon', projectId: projeId(s0, 'Motor ECU') });
  const s = oku(s1, { issues: [isKaydi(300, 'Batarya — hücre dengeleme', { due_date: gun(3) }), isKaydi(301, 'Batarya — Kalibrasyon')] });
  const is = bul(s, 'Hücre dengeleme');
  assert.deepEqual([is.link!.iid, is.due], [300, gun(3)]);
  assert.deepEqual(oneriler(s).map((o) => o.title), ['Kalibrasyon'], 'başka projedeki aynı adlı iş bağlanmaz');
  assert.equal(bul(s, 'Kalibrasyon').link, null);
});

const oneri = (iid: number) => `gl:is:ekip/isler#${iid}`;
const can = (s: State) => Object.values(s.sections).find((x) => x.title === 'CAN haberleşmesi')!;

test('öneri istenen başlığa, güne ve sıraya alınır', () => {
  const s0 = oku(ornek(), { issues: [isKaydi(300, 'Motor ECU — Termokapül okuma')] }), hedef = bul(s0, 'Dünkü testin raporunu yaz');
  const r = yap(s0, { type: 'suggestion.take', id: oneri(300), sectionId: can(s0).id, day: PZT, before: hedef.id }), t = r.state.tasks[r.created!]!;
  assert.deepEqual([t.title, t.sectionId, t.day, t.link!.iid], ['Termokapül okuma', can(s0).id, PZT, 300]);
  assert.ok(t.pos < hedef.pos);
  const projede = yap(s0, { type: 'suggestion.take', id: oneri(300), sectionId: can(s0).id, week: null });
  assert.deepEqual([projede.state.tasks[projede.created!]!.week, projede.notice], [null, 'Projeye eklendi']);
});

test('projesi bilinmeyen öneri başlığa bırakılınca o projeye geçer, adı da öğrenilir', () => {
  const s0 = oku(ornek(), { issues: [isKaydi(300, 'PRJ-X — Kalibrasyon')] }), motor = projeId(s0, 'Motor ECU');
  const r = yap(s0, { type: 'suggestion.take', id: oneri(300), sectionId: can(s0).id });
  assert.deepEqual([r.state.tasks[r.created!]!.projectId, r.state.projects[motor]!.labels], [motor, ['PRJ-X']]);
});

test('geçilen öneri kaybolmaz: ayrı listede durur, istenince geri gelir', () => {
  const kayit = { issues: [isKaydi(300, 'Batarya — Hücre dengeleme'), isKaydi(301, 'Batarya — Soğutma')] };
  const s = oku(sirala(oku(ornek(), kayit), { type: 'suggestion.skip', id: oneri(300) }), kayit), adlar = (l: { title: string }[]) => l.map((x) => x.title);
  assert.deepEqual([adlar(offers(s, PZT).fresh), adlar(offers(s, PZT).skipped)], [['Soğutma'], ['Hücre dengeleme']]);
  const { state, notice } = yap(s, { type: 'suggestion.back', id: oneri(300) });
  assert.equal(notice, 'Öneri geri geldi');
  assert.deepEqual([offers(state, PZT).fresh.length, offers(state, PZT).skipped], [2, []]);
});

test('görev elle bir işe bağlanınca önerisi kalkar, bağ kaldırılınca geri gelir', () => {
  const kayit = { issues: [isKaydi(300, 'Batarya — Hücre dengeleme')] }, s0 = oku(ornek(), kayit), is = bul(s0, 'Anten seçeneklerini karşılaştır');
  const link = s0.suggestions[oneri(300)]!.link!, bagli = sirala(s0, { type: 'task.edit', id: is.id, link });
  assert.deepEqual([bagli.tasks[is.id]!.link, bagli.suggestions[oneri(300)]!.state], [link, 'taken']);
  assert.deepEqual(oneriler(oku(bagli, kayit)), []);
  const eklenen = yap(s0, { type: 'task.add', title: 'Hücreleri dengele', projectId: null, link });
  assert.equal(eklenen.state.suggestions[oneri(300)]!.state, 'taken', 'yeni görevle birlikte bağlanınca da');
  assert.deepEqual(oneriler(sirala(bagli, { type: 'task.edit', id: is.id, link: null })).map((x) => x.id), [oneri(300)]);
});

test('başlık bir işe bağlanır: önerilmez, bilgisi her okumada yenilenir', () => {
  const s0 = ornek(), link = parseIssue(`${SUNUCU}/Ekip/isler/-/issues/300`, s0, null)!;
  const s1 = sirala(s0, { type: 'section.link', id: can(s0).id, link });
  assert.deepEqual(linkedIssues(s1, SUNUCU).get('Ekip/isler'), [300]);
  const s2 = oku(s1, { issues: [isKaydi(300, 'Motor ECU — Haberleşme', { time_stats: { time_estimate: 7200, total_time_spent: 3600 } })] });
  assert.deepEqual(oneriler(s2), []);
  assert.deepEqual([can(s2).link!.project, can(s2).link!.spent, can(s2).link!.state], ['ekip/isler', 3600, 'opened']);
  const s3 = oku(s2, { linked: [isKaydi(300, 'Motor ECU — Haberleşme', { state: 'closed', closed_at: iso(PZT) })] });
  assert.equal(can(s3).link!.state, 'closed');
  assert.deepEqual(oneriler(s3), [], 'başlık için “bitti mi” sorulmaz');
  assert.equal(can(sirala(s3, { type: 'section.link', id: can(s0).id, link: null })).link, null);
});

test('iş; adresiyle, projesiyle ya da yalnız numarasıyla bulunur', () => {
  const s = oku(ornek(), { issues: [isKaydi(300, 'Batarya — Hücre dengeleme', { due_date: gun(3) })] }), ev = { url: SUNUCU, project: 'ekip/isler' };
  const bul = (metin: string, nereden: typeof ev | null = ev) => { const l = parseIssue(metin, s, nereden); return l && [l.url, l.project, l.iid, l.due]; };
  const bilinen = ['https://gitlab.ornek/ekip/isler/-/issues/300', 'ekip/isler', 300, gun(3)];
  for (const yazi of ['https://gitlab.ornek/ekip/isler/-/issues/300#note_5', 'gitlab.ornek/ekip/isler/-/issues/300?x=1', 'ekip/isler#300', '#300', '300', '#300 Hücre dengeleme']) {
    assert.deepEqual(bul(yazi), bilinen, yazi);
  }
  assert.deepEqual(bul('#300', null), bilinen, 'bağlantı kapalıyken de bilinen iş bulunur');
  assert.deepEqual(bul('https://gitlab.ornek/ekip/kart/-/work_items/7'), ['https://gitlab.ornek/ekip/kart/-/issues/7', 'ekip/kart', 7, null]);
  assert.deepEqual(bul('#12'), ['https://gitlab.ornek/ekip/isler/-/issues/12', 'ekip/isler', 12, null], 'bilinmeyen numara işlerin durduğu projededir');
  assert.deepEqual(bul('ekip/kart#7'), ['https://gitlab.ornek/ekip/kart/-/issues/7', 'ekip/kart', 7, null]);
  for (const yazi of ['', 'rapor', 'https://gitlab.ornek/ekip/isler', '#0', '3 kablo']) assert.equal(bul(yazi), null, yazi);
  assert.equal(bul('#12', null), null, 'sunucu bilinmiyorsa numara yetmez');
  assert.deepEqual(knownIssues(s).map((x) => [x.link!.iid, x.title]), [[300, 'Hücre dengeleme']]);
});

test('günlükte göreve ve başlığa bağlanmış işler de seçilir, her iş bir kez gelir', () => {
  const s0 = oku(ornek(), { issues: [isKaydi(300, 'Hücre dengeleme'), isKaydi(301, 'Motor ECU — Sürücü', { updated_at: iso(PZT) })] });
  const adlar = (s: State) => workIssues(s).map((x) => `#${x.link.iid} ${x.title}`);
  assert.deepEqual(adlar(s0).slice(0, 2), ['#301 Sürücü', '#300 Hücre dengeleme'], 'en son değişen önce');
  const bagli = Object.values(s0.tasks).filter((t) => t.link).map((t) => t.link!.iid), basliklar = Object.values(s0.sections).filter((x) => x.link).map((x) => x.link!.iid);
  assert.deepEqual(workIssues(s0).map((x) => x.link.iid).sort(), [...new Set([300, 301, ...bagli, ...basliklar])].sort());
  // Göreve dönüşen iş önerilerden düşer, burada kalır. Aynı işe bağlı ikinci görev onu yinelemez.
  const alinan = sirala(s0, { type: 'suggestion.take', id: oneriler(s0).find((x) => x.link!.iid === 301)!.id });
  const s = sirala(alinan, { type: 'task.add', title: 'Aynı işin ikinci adımı', projectId: null, link: workIssues(alinan)[0]!.link });
  assert.ok(!knownIssues(s).some((x) => x.link!.iid === 301));
  assert.deepEqual(adlar(s).filter((x) => x.startsWith('#301')), ['#301 Sürücü']);
});

// Sunucu kimliği: aynı proje yolu ve iş numarası başka sunucuda ayrı bir iştir.

const [A, B] = ['https://a.test', 'https://b.test/gitlab'];
const uzak = (server: string, iid: number, title: string, ek: Partial<RawIssue> = {}) =>
  isKaydi(iid, title, { web_url: `${server}/team/app/-/issues/${iid}`, references: { full: `team/app#${iid}` }, ...ek });
/** A sunucusundaki 31’e bağlı bir görev ile 32’ye bağlı bir başlık. */
function ikiSunucu() {
  const s0 = ornek(), bag = (iid: number) => parseIssue(`${A}/team/app/-/issues/${iid}`, s0, null)!;
  const t = yap(s0, { type: 'task.add', title: 'Sürücü ayarı', projectId: null, link: bag(31) }, baglam(PZT, '09:00'));
  return { s: sirala(t.state, { type: 'section.link', id: can(s0).id, link: bag(32) }), id: t.created! };
}

test('başka sunucudan okunan aynı numaralı iş göreve, başlığa ve son güne dokunmaz', () => {
  const { s, id } = ikiSunucu(), acik = (server: string) => [uzak(server, 31, 'Sürücü', { due_date: gun(9) }), uzak(server, 32, 'Haberleşme', { due_date: gun(9) })];
  const kapali = uzak(B, 31, 'Sürücü', { state: 'closed', closed_at: iso(PZT) });
  const b = oku(s, { server: B, issues: acik(B) });
  assert.deepEqual([b.tasks, b.sections], [s.tasks, s.sections]);
  assert.deepEqual(oneriler(b).map((x) => x.link!.url), [31, 32].map((n) => `${B}/team/app/-/issues/${n}`), 'B’nin işleri kendi başına önerilir');
  assert.deepEqual(oneriler(oku(s, { server: B, linked: [kapali] })), [], 'B’de kapanan iş A’daki görev için sorulmaz');
  assert.deepEqual([linkedIssues(s, B), linkedIssues(s, A)], [new Map(), new Map([['team/app', [31, 32]]])]);
  const a = oku(s, { server: A, issues: acik(A) });
  assert.deepEqual([a.tasks[id]!.due, a.tasks[id]!.link!.due, can(a).link!.due, oneriler(a)], [gun(9), gun(9), gun(9), []], 'kendi sunucusundan gelen bilgi işlenir');
});

test('geçilmiş öneri yalnız kendi sunucusundaki işi gizler', () => {
  const s0 = oku(ornek(), { server: A, issues: [uzak(A, 31, 'Sürücü')] }), s = sirala(s0, { type: 'suggestion.skip', id: oneriler(s0)[0]!.id });
  assert.deepEqual(oneriler(oku(s, { server: A, issues: [uzak(A, 31, 'Sürücü')] })), [], '1.6.0’da geçilen öneri geçilmiş kalır');
  assert.deepEqual(oneriler(oku(s, { server: B, issues: [uzak(B, 31, 'Başka iş')] })).map((x) => [x.title, x.link!.url]), [['Başka iş', `${B}/team/app/-/issues/31`]]);
});

test('kısa numara bağlı sunucudaki işi bulur, yapıştırılan tam adres olduğu gibi kalır', () => {
  const { s } = ikiSunucu(), bul = (metin: string, url: string | null) => parseIssue(metin, s, url === null ? null : { url, project: 'team/app' })?.url ?? null;
  for (const yazi of ['#31', '31', '#31 Sürücü ayarı', 'team/app#31']) assert.equal(bul(yazi, B), `${B}/team/app/-/issues/31`, yazi);
  assert.equal(bul(`${A}/team/app/-/issues/31`, B), `${A}/team/app/-/issues/31`);
  assert.equal(bul(`${B}/team/app/-/issues/31`, A), `${B}/team/app/-/issues/31`);
  assert.equal(parseIssue('#31', s, { url: A, project: 'team/app' }), Object.values(s.tasks).find((t) => t.link?.project === 'team/app')!.link, 'bilinen işin ayrıntısı gelir');
  const ikisi = oku(s, { server: B, issues: [uzak(B, 31, 'Başka iş')] });
  assert.equal(parseIssue('#31', ikisi, null), null, 'bağlantı kapalıyken iki sunucudan biri seçilmez');
  assert.equal(parseIssue('#31', ikisi, { url: B, project: 'team/app' })!.url, `${B}/team/app/-/issues/31`);
});

test('birleştirme isteği yalnız kendi sunucusundaki işi bitirmiş sayılır', () => {
  const { s, id } = ikiSunucu(), mr = (server: string, description: string, ek: Partial<RawMerge> = {}) =>
    oneriler(oku(s, { server, merges: [birlesen(9, 'Sürücü', 'team/app', { web_url: `${server}/team/app/-/merge_requests/9`, description, ...ek })] })).map((x) => x.taskId);
  for (const metin of ['Closes #31', 'Closes team/app#31', `Closes ${A}/team/app/-/issues/31`, 'bkz. /team/app/-/issues/31']) {
    assert.deepEqual([mr(A, metin), mr(B, metin)], [[id], []], metin);
  }
  assert.deepEqual(mr(A, `Closes ${B}/team/app/-/issues/31`), [], 'A’daki istek B’nin işini anıyor');
  assert.deepEqual([mr(A, '', { source_branch: '31-surucu' }), mr(B, '', { source_branch: '31-surucu' })], [[id], []]);
});

test('GitLab kendine yazılandan farklı bir ad verse de iş aynı iştir', () => {
  // Kullanıcı sunucuyu iç adresiyle yazmış, GitLab adreslerini dışarıdaki adıyla veriyor.
  const ic = 'http://10.0.0.5', { s, id } = ikiSunucu(), ev = { url: ic, project: 'team/app' };
  const elle = sirala(s, { type: 'task.edit', id, link: parseIssue('#31', ornek(), ev) }), okunan = oku(elle, { server: ic, issues: [uzak(A, 31, 'Sürücü', { due_date: gun(9) }), uzak(A, 33, 'Yeni')] });
  assert.deepEqual([okunan.tasks[id]!.due, okunan.tasks[id]!.link!.url, oneriler(okunan).map((x) => x.link!.iid)], [gun(9), `${A}/team/app/-/issues/31`, [33]]);
  assert.equal(parseIssue('#31', okunan, ev), okunan.tasks[id]!.link, 'numara yazılınca da aynı iş bulunur');
  assert.deepEqual(linkedIssues(okunan, ic), new Map([['team/app', [31, 32]]]), 'görevin işi sonraki okumalarda da izlenir');
  assert.deepEqual(oneriler(oku(s, { server: 'http://a.test', issues: [uzak('http://a.test', 31, 'Sürücü')] })), [], 'http ve https aynı sunucudur');
});
