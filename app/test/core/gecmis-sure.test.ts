// GitLab’daki geçmiş süreler: gün, toplama, eksi düzeltmeler, günlükle karşılaştırma ve içeri alma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal, type Command } from '../../src/core/commands.ts';
import { emptyState, type State, type WorkEntry } from '../../src/core/model.ts';
import { dayOfTime, gatherTimes, importsOf, timesSpan, timesTable, type RawTime, type TimeRow, type TimesReading } from '../../src/core/timelogs.ts';
import { markNote, markOf } from '../../src/core/work.ts';
import { baglam, projeId, yap } from './yardim.ts';

const SUNUCU = 'https://git.test', YOL = 'ekip/isler', BUGUN = '2026-12-25';
const ADLAR: Record<number, [ad: string, ...etiketler: string[]]> = { 31: ['Motor ECU — Termokapül okuma', 'S1::Yazılım'], 32: ['Şarj eğrisi raporu', 'S3::Batarya'], 33: ['Toplantı & Destek'] };
const adres = (iid: number, yol = YOL, sunucu = SUNUCU) => `${sunucu}/${yol}/-/issues/${iid}`;
let no = 0;
/** Deniz’in bir işe yazdığı süre. Saati verilmezse o günün öğlenidir. */
const sure = (iid: number, gun: string, dk: number, ek: Partial<RawTime> = {}): RawTime => {
  const [title, ...labels] = ADLAR[iid] ?? [`İş ${iid}`];
  return { id: ++no, at: gun.includes('T') ? gun : `${gun}T12:00:00+03:00`, seconds: dk * 60, username: 'deniz', summary: '', issue: { iid, title, url: adres(iid), labels }, merge: false, ...ek };
};
const YER = { server: SUNUCU, project: YOL, user: 'deniz', from: '2026-10-25', to: BUGUN };
const topla = (...times: RawTime[]) => gatherTimes({ times, unread: 0, total: times.length }, YER);
const gunler = (r: TimesReading) => r.days.map((t) => [t.key, t.minutes]);
const satirlar = (s: State, r: TimesReading) => timesTable(s, r).rows;
const kisa = (rows: TimeRow[]) => rows.map((r) => [r.key, r.kind, r.on, ...r.entries.map((e) => e.title)]);

const ctx = () => baglam(BUGUN, '18:00');
const yaz = (s: State, ...komutlar: Command[]) => komutlar.reduce((x, k) => yap(x, k, ctx()).state, s);
const kayitlar = (s: State) => Object.values(s.workEntries).sort((a, b) => a.day.localeCompare(b.day) || a.pos - b.pos);
const projeli = () => yaz(emptyState(), { type: 'project.add', name: 'Motor ECU', color: '#ff7b61', icon: 'chip' }, { type: 'project.add', name: 'Batarya', color: '#ffd052', icon: 'battery' });
/** Seçili gelen satırları alır. */
const al = (s: State, r: TimesReading, sec: (x: TimeRow) => boolean = (x) => x.on) => yap(s, { type: 'work.import', rows: importsOf(timesTable(s, r), r.site, satirlar(s, r).filter(sec))! }, ctx());
const bag = (iid: number, ek: { project?: string; url?: string } = {}) => ({ project: YOL, iid, url: adres(iid), ...ek });

test('gün: tarihiyle yazılan süre o günündür, saatiyle gelen bu bilgisayarın gününe düşer', () => {
  const onceki = process.env.TZ;
  process.env.TZ = 'Europe/Istanbul';
  try {
    assert.equal(dayOfTime('2026-12-20T00:00:00Z'), '2026-12-20');
    assert.equal(dayOfTime('2026-12-20T00:00:00-05:00'), '2026-12-20');
    assert.equal(dayOfTime('2026-12-20T20:59:59Z'), '2026-12-20');
    assert.equal(dayOfTime('2026-12-20T21:00:01Z'), '2026-12-21');
    assert.equal(dayOfTime('2026-12-20T23:30:00.123+03:00'), '2026-12-20');
    // Yeni sürümün takvimi, tarayıcının gece yarısını gönderir.
    assert.equal(dayOfTime('2026-12-19T21:00:00Z'), '2026-12-20');
  } finally {
    if (onceki === undefined) delete process.env.TZ;
    else process.env.TZ = onceki;
  }
  for (const kotu of ['', 'dün', '2026-12-20', '2026-13-01T10:00:00Z', '2026-02-30T00:00:00Z', '2026-12-20T25:00:00Z', '2026-12-20T10:00:00']) assert.equal(dayOfTime(kotu), null, kotu);
});

test('aralık iki takvim ayıdır, kısa ayda ayın son gününden başlar', () => {
  assert.deepEqual(['2026-12-25', '2026-12-31', '2026-04-30', '2027-01-15'].map((g) => timesSpan(g)[0]), ['2026-10-25', '2026-10-31', '2026-02-28', '2026-11-15']);
  assert.equal(timesSpan('2026-12-25')[1], '2026-12-25');
});

test('aynı işin aynı gündeki süreleri toplanır, açıklamaları bir kez yazılır', () => {
  const r = topla(
    sure(31, '2026-12-22', 90, { summary: 'ADC sayaçları' }), sure(31, '2026-12-22', 30, { summary: 'ADC sayaçları' }), sure(31, '2026-12-22', 45, { summary: 'DMA' }),
    sure(31, '2026-12-23', 60), sure(32, '2026-12-22', 120),
  );
  assert.deepEqual(gunler(r), [['31/2026-12-23', 60], ['31/2026-12-22', 165], ['32/2026-12-22', 120]]);
  assert.equal(r.days[1]!.note, 'ADC sayaçları · DMA');
  assert.deepEqual([r.days[1]!.link, r.days[1]!.ids.length, r.site], [bag(31), 3, 'git.test']);
  // Dakika, saniyelerin toplamından yuvarlanır. En kısa süre de kaybolmaz.
  assert.deepEqual(gunler(topla(sure(31, '2026-12-22', 0.5), sure(31, '2026-12-22', 0.7), sure(32, '2026-12-22', 0.2))), [['31/2026-12-22', 1], ['32/2026-12-22', 1]]);
});

test('sığmayan açıklama yarım alınmaz', () => {
  const uzun = 'a'.repeat(300), not = topla(sure(31, '2026-12-22', 30, { summary: uzun }), sure(31, '2026-12-22', 30, { summary: 'b'.repeat(300) }), sure(31, '2026-12-22', 30, { summary: 'kısa' })).days[0]!.note;
  assert.equal(not, `${uzun} · kısa`);
});

test('başkasının süresi, başka projenin işi, birleştirme isteği ve okunamayan satır alınmaz, sayısı söylenir', () => {
  const r = gatherTimes({
    times: [
      sure(31, '2026-12-22', 60), sure(31, '2026-12-22', 480, { username: 'ece' }), sure(9, '2026-12-22', 60, { issue: { iid: 9, title: 'Yan iş', url: adres(9, 'baska/isler'), labels: [] } }),
      sure(9, '2026-12-22', 60, { issue: { iid: 9, title: 'Benzer yol', url: adres(9, 'ust/ekip/isler'), labels: [] } }), sure(5, '2026-12-22', 60, { issue: null, merge: true }),
      sure(5, '2026-12-22', 60, { issue: null }), sure(31, 'dün', 60), sure(31, '2026-10-24', 60), sure(31, '2026-12-26', 60), sure(31, '2026-12-21', 0),
    ], unread: 2, total: 15,
  }, YER);
  assert.deepEqual(gunler(r), [['31/2026-12-22', 60]]);
  assert.deepEqual([r.merges, r.outside, r.unread, r.hidden], [1, 3, 4, 3]);
  assert.equal(gatherTimes({ times: [], unread: 0, total: null }, YER).hidden, null);
});

test('sunucunun kendine verdiği ad ve kurulduğu klasör farklı olabilir, projenin yolu aynı olmalıdır', () => {
  const oku = (server: string, url: string, project = YOL) => gatherTimes({ times: [sure(31, '2026-12-22', 60, { issue: { iid: 31, title: 'A', url, labels: [] } })], unread: 0, total: 1 }, { ...YER, server, project });
  assert.equal(oku('http://10.0.0.5', 'https://git.sirket.test/Ekip/Isler/-/work_items/31').days.length, 1);
  assert.equal(oku('https://sirket.test/gitlab', 'https://sirket.test/gitlab/ekip/isler/-/issues/31').days.length, 1);
  assert.equal(oku('https://sirket.test/gitlab', 'https://sirket.test/ekip/isler/-/issues/31').outside, 1);
});

test('eksi düzeltme önce kendi gününden, sonra yakın önceki günlerden, en son ileri tarihliden düşülür', () => {
  assert.deepEqual(gunler(topla(sure(31, '2026-12-22', 120), sure(31, '2026-12-22', -30))), [['31/2026-12-22', 90]]);
  // 23’ünde 60 dakika var, 90 dakikalık düzeltmenin kalanı 22’sine geçer, 18’i ve sonradan yazılan 24’ü durur.
  assert.deepEqual(gunler(topla(sure(31, '2026-12-18', 60), sure(31, '2026-12-22', 60), sure(31, '2026-12-23', 60), sure(31, '2026-12-23', -90), sure(31, '2026-12-24', 45))),
    [['31/2026-12-24', 45], ['31/2026-12-23', 0], ['31/2026-12-22', 30], ['31/2026-12-18', 60]]);
  assert.deepEqual(gunler(topla(sure(31, '2026-12-24', 60), sure(31, '2026-12-20', -15))), [['31/2026-12-24', 45]]);
  // Başka işin süresine dokunmaz, karşılığı bulunmayan bölüm söylenir.
  const r = topla(sure(31, '2026-12-22', 60), sure(32, '2026-12-22', 60), sure(31, '2026-12-23', -300));
  assert.deepEqual([gunler(r), r.left], [[['31/2026-12-22', 0], ['32/2026-12-22', 60]], 240]);
  assert.deepEqual(kisa(satirlar(emptyState(), r)), [['32/2026-12-22', 'new', true]]);
});

test('günlükte olmayan süre seçili gelir: projesini bulur, projenin adı başlıkta yinelenmez', () => {
  const s = projeli(), r = topla(sure(31, '2026-12-22', 90), sure(32, '2026-12-21', 60), sure(33, '2026-12-20', 30), sure(31, '2026-12-19', 1441)), rows = satirlar(s, r);
  assert.deepEqual(rows.map((x) => [x.title, x.projectId, x.kind, x.on]), [
    ['Termokapül okuma', projeId(s, 'Motor ECU'), 'new', true], ['Şarj eğrisi raporu', projeId(s, 'Batarya'), 'new', true],
    ['Toplantı & Destek', null, 'new', true], ['Termokapül okuma', projeId(s, 'Motor ECU'), 'long', false],
  ]);
  // Bir güne sığmayan süre seçilse de yazılmaz.
  assert.equal(importsOf({ rows, same: 0, gone: [] }, r.site, [rows[3]!]), null);
});

test('elle yazılmış benzeri olan süre ayrı durur ve seçili gelmez', () => {
  const s = yaz(projeli(),
    { type: 'work.add', day: '2026-12-22', title: 'Sabah bakılan iş', minutes: 20, link: bag(31) },
    { type: 'work.add', day: '2026-12-21', title: 'Şarj eğrileri raporu', minutes: null },
    { type: 'work.add', day: '2026-12-20', title: 'Lehim', minutes: 60 },
    { type: 'work.add', day: '2026-12-19', title: 'Lehim', minutes: 60, link: bag(77) },
  ), proje = yaz(s, { type: 'work.add', day: '2026-12-18', title: 'Lehim', minutes: 60, projectId: projeId(s, 'Batarya') });
  const r = topla(sure(31, '2026-12-22', 90), sure(32, '2026-12-21', 60), sure(33, '2026-12-20', 60), sure(33, '2026-12-19', 60), sure(31, '2026-12-18', 60), sure(32, '2026-12-18', 60));
  assert.deepEqual(kisa(satirlar(proje, r)), [
    ['31/2026-12-22', 'similar', false, 'Sabah bakılan iş'], ['32/2026-12-21', 'similar', false, 'Şarj eğrileri raporu'], ['33/2026-12-20', 'similar', false, 'Lehim'],
    ['33/2026-12-19', 'new', true], ['31/2026-12-18', 'new', true], ['32/2026-12-18', 'similar', false, 'Lehim'],
  ]);
});

test('süresi GitLab’a başka gün girilmiş işin satırı yakın günlerde aranır, kendi gününü bulmuş satır yeniden sayılmaz', () => {
  const kur = (...satirlari: [gun: string, ad: string, dk: number, iid?: number][]) =>
    yaz(projeli(), ...satirlari.map(([day, title, minutes, iid]): Command => ({ type: 'work.add', day, title, minutes, ...(iid && { link: bag(iid) }) })));
  const tek = (s: State, gun = '2026-12-22', dk = 90) => kisa(satirlar(s, topla(sure(31, gun, dk))))[0]!.slice(1);
  assert.deepEqual(tek(kur(['2026-12-18', 'Kart', 20, 31])), ['similar', false, 'Kart']);
  assert.deepEqual(tek(kur(['2026-12-07', 'Kart', 20, 31])), ['new', true]);
  assert.deepEqual(tek(kur(['2026-12-20', 'Termokapül okuma', 90])), ['similar', false, 'Termokapül okuma']);
  assert.deepEqual(tek(kur(['2026-12-20', 'Termokapül okuma', 75])), ['new', true]);
  assert.deepEqual(tek(kur(['2026-12-20', 'Lehim', 90])), ['new', true]);
  // En yakın üç gün yeter, yakın olan önce.
  assert.deepEqual(tek(kur(['2026-12-10', 'D', 5, 31], ['2026-12-23', 'A', 5, 31], ['2026-12-18', 'C', 5, 31], ['2026-12-24', 'B', 5, 31])), ['similar', false, 'A', 'B', 'C']);
  const iki = satirlar(kur(['2026-12-22', 'Kart', 90, 31]), topla(sure(31, '2026-12-22', 90), sure(31, '2026-12-23', 45)));
  assert.deepEqual(kisa(iki), [['31/2026-12-23', 'new', true], ['31/2026-12-22', 'similar', false, 'Kart']]);
});

test('satırın işi görevinden ya da başlığından da bilinir, sunucunun başka adı benzerliği bozmaz', () => {
  let s = yaz(projeli(), { type: 'task.add', title: 'Kart kontrolü', projectId: null, link: { ...bag(31), state: 'opened', due: null, spent: 0, estimate: 0 } });
  s = yaz(s, { type: 'work.log', id: Object.keys(s.tasks)[0]!, day: '2026-12-22', minutes: 15 });
  s = yaz(s, { type: 'work.edit', id: kayitlar(s)[0]!.id, link: null });
  assert.deepEqual(kisa(satirlar(s, topla(sure(31, '2026-12-22', 90)))), [['31/2026-12-22', 'similar', false, 'Kart kontrolü']]);
  // Kullanıcı sunucuyu kendi yazdığı adresle bağladı, işin adresinde sunucunun kendi adı var.
  const r = gatherTimes({ times: [sure(31, '2026-12-22', 90)], unread: 0, total: 1 }, { ...YER, server: 'http://10.0.0.5' });
  const elle = yaz(projeli(), { type: 'work.add', day: '2026-12-22', title: 'Kart', minutes: 20, link: bag(31, { url: adres(31, YOL, 'http://10.0.0.5') }) });
  assert.deepEqual(kisa(satirlar(elle, r)), [['31/2026-12-22', 'similar', false, 'Kart']]);
  const baska = yaz(projeli(), { type: 'work.add', day: '2026-12-22', title: 'Kart', minutes: 90, link: bag(31, { url: adres(31, YOL, 'https://eski.test') }) });
  assert.deepEqual(kisa(satirlar(baska, r)), [['31/2026-12-22', 'new', true]]);
});

test('seçilenler tek işlemde alınır: günü, süresi, notu, işi ve kaynağı yazılır, girilmesi istenmez, saat uydurulmaz', () => {
  const s = projeli(), r = topla(sure(32, '2026-12-22', 60), sure(31, '2026-12-22', 90, { summary: 'ADC sayaçları' }), sure(31, '2026-12-24', 30));
  const { state, notice, changes, undoable } = al(s, r), [a, b, c] = kayitlar(state);
  assert.deepEqual([notice, undoable, changes.length], ['3 kayıt GitLab’dan günlüğe alındı.', true, 3]);
  assert.deepEqual([a!.title, a!.day, a!.minutes, a!.link, a!.projectId], ['Şarj eğrisi raporu', '2026-12-22', 60, bag(32), projeId(s, 'Batarya')]);
  assert.deepEqual([b!.title, b!.minutes, b!.note, b!.projectName, b!.taskId], ['Termokapül okuma', 90, 'ADC sayaçları', 'Motor ECU', null]);
  assert.deepEqual(b!.source, { site: 'git.test', ids: [r.days.find((t) => t.key === '31/2026-12-22')!.ids[0]], day: '2026-12-22', minutes: 90 });
  assert.equal(c!.day, '2026-12-24');
  assert.deepEqual([a, b, c].map((e) => markOf(e!)), ['done', 'done', 'done']);
  assert.deepEqual(state.workDays, {});
  // Süresi sonradan değişirse GitLab’daki süre söylenir.
  const degisen = kayitlar(yaz(state, { type: 'work.edit', id: b!.id, minutes: 120 })).find((e) => e.id === b!.id)!;
  assert.match(markNote(degisen)!, /^GitLab’da 1 sa 30 dk · Şimdi 2 sa · /);
});

test('ikinci aktarım hiçbir şeyi iki kez yazmaz, satır taşınsa da tanınır', () => {
  const r = topla(sure(31, '2026-12-22', 90), sure(32, '2026-12-22', 60)), ilk = al(projeli(), r).state;
  assert.deepEqual([satirlar(ilk, r), timesTable(ilk, r).same], [[], 2]);
  const tasinan = yaz(ilk, { type: 'work.edit', id: kayitlar(ilk)[0]!.id, day: '2026-12-21', title: 'Başka ad', link: null });
  assert.deepEqual([satirlar(tasinan, r), timesTable(tasinan, r).same], [[], 2]);
  // Ekran eskiyse ve aynı satırlar yeniden gönderilirse de değişen bir şey olmaz.
  const yine = yap(ilk, { type: 'work.import', rows: importsOf(timesTable(projeli(), r), r.site, satirlar(projeli(), r))!.map((x) => ({ ...x, projectId: null })) }, ctx());
  assert.deepEqual([yine.changes, yine.notice], [[], 'Bu süreler zaten günlükte, bir şey değişmedi.']);
  // Silinen satır yeniden önerilir. Başka sunucunun aynı numaralı kaydı ayrı bir kayıttır.
  const silinen = yaz(ilk, { type: 'work.remove', id: kayitlar(ilk)[0]!.id });
  assert.equal(satirlar(silinen, r).length, 1);
  assert.deepEqual(satirlar(ilk, { ...r, site: 'eski.test' }).map((x) => x.kind), ['similar', 'similar']);
});

test('alındıktan sonra GitLab’da değişen süre ayrı sorulur, kullanıcının değiştirdiği kendiliğinden seçilmez', () => {
  const ilk = sure(31, '2026-12-22', 90), r = topla(ilk), s = al(projeli(), r).state, artan = topla(ilk, sure(31, '2026-12-22', 30));
  assert.deepEqual(kisa(satirlar(s, artan)), [['31/2026-12-22', 'changed', true, 'Termokapül okuma']]);
  const yeni = al(s, artan);
  assert.equal(yeni.notice, '1 kaydın süresi yenilendi.');
  const [e] = kayitlar(yeni.state);
  assert.deepEqual([e!.minutes, e!.markedMinutes, e!.source!.ids.length, kayitlar(yeni.state).length, satirlar(yeni.state, artan)], [120, 120, 2, 1, []]);
  // Kullanıcı adını, notunu ya da gününü değiştirdiyse onlar durur.
  const adli = al(yaz(s, { type: 'work.edit', id: kayitlar(s)[0]!.id, title: 'Kendi adım', note: 'notum', day: '2026-12-21' }), artan).state;
  assert.deepEqual(kayitlar(adli).map((x) => [x.title, x.note, x.day, x.minutes]), [['Kendi adım', 'notum', '2026-12-21', 120]]);
  const elle = yaz(s, { type: 'work.edit', id: kayitlar(s)[0]!.id, minutes: 100 });
  assert.deepEqual(kisa(satirlar(elle, artan)), [['31/2026-12-22', 'changed', false, 'Termokapül okuma']]);
  assert.deepEqual([satirlar(elle, r), timesTable(elle, r).same], [[], 1]);
  // Azalan süre de değişmiştir. Tamamı geri alınan ya da silinen satır günlükten kendiliğinden kalkmaz.
  assert.deepEqual(kisa(satirlar(s, topla(ilk, sure(31, '2026-12-22', -30)))).map((x) => x[1]), ['changed']);
  for (const giden of [topla(ilk, sure(31, '2026-12-22', -90)), topla(sure(32, '2026-12-01', 5))]) assert.deepEqual(timesTable(s, giden).gone.map((x) => x.title), ['Termokapül okuma']);
  assert.deepEqual(timesTable(s, { ...topla(), from: '2026-12-23' }).gone, []);
});

test('alınan satır bir göreve bağlanıp başka satırla birleşirse kaynağı kaybolmaz', () => {
  const r = topla(sure(31, '2026-12-22', 90), sure(32, '2026-12-22', 60));
  let s = al(projeli(), r).state;
  s = yaz(s, { type: 'task.add', title: 'Kart', projectId: null });
  const taskId = Object.keys(s.tasks)[0]!, [a, b] = kayitlar(s) as [WorkEntry, WorkEntry];
  s = yaz(s, { type: 'work.edit', id: a.id, taskId }, { type: 'work.edit', id: b.id, taskId, merge: 'add' });
  const [tek, ...baska] = kayitlar(s);
  assert.deepEqual([baska.length, tek!.minutes, tek!.source!.ids.length, tek!.source!.minutes, markOf(tek!)], [0, 150, 2, 150, 'done']);
  assert.deepEqual([satirlar(s, r), timesTable(s, r).same], [[], 1]);
  // Kaydın yarısı okunamadıysa değişti sayılmaz.
  assert.deepEqual([satirlar(s, { ...r, days: r.days.slice(0, 1) }), timesTable(s, { ...r, days: r.days.slice(0, 1) }).same], [[], 1]);
});

test('önizlemeden sonra günlük değiştiyse seçim yazılmaz, bozuk satır reddedilir', () => {
  const s = projeli(), r = topla(sure(31, '2026-12-22', 90)), secim = satirlar(s, r), sonra = yaz(s, { type: 'work.add', day: '2026-12-22', title: 'Kart', minutes: 15, link: bag(31) });
  assert.equal(importsOf(timesTable(sonra, r), r.site, secim), null);
  assert.equal(importsOf(timesTable(s, r), r.site, [{ key: '99/2026-12-22', kind: 'new', minutes: 90 }]), null);
  assert.equal(importsOf(timesTable(s, r), r.site, [{ ...secim[0]!, minutes: 91 }]), null);
  // Benzerini görüp seçen kullanıcı ikisini de tutar.
  assert.equal(kayitlar(al(sonra, r, () => true).state).length, 2);
  const [satir] = importsOf(timesTable(s, r), r.site, secim)!, dene = (ek: object) => () => yap(s, { type: 'work.import', rows: [{ ...satir!, ...ek }] }, ctx());
  for (const ek of [{ day: '2026-12-26' }, { minutes: 1441 }, { minutes: 0 }, { source: { ...satir!.source, ids: [] } }, { source: { ...satir!.source, site: '' } }, { projectId: 'yok' }]) assert.throws(dene(ek), Refusal, JSON.stringify(ek));
  assert.throws(() => yap(s, { type: 'work.import', rows: [] }, ctx()), Refusal);
});
