import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { State } from '../../src/core/model.ts';
import { answeredWaits, attendedIn, blocks, defaultDue, dueBetween, foremost, landing, openWaits, planned, planView, progress, slotOf, stepped, toAttend, type Wish } from '../../src/core/plan.ts';
import { meetingsOn, otherDays } from '../../src/core/calendar.ts';
import { addDays, monthDays, weekday } from '../../src/core/dates.ts';
import { parseQuick } from '../../src/core/quick.ts';
import { demoState } from '../../src/core/demo.ts';
import { markOf } from '../../src/core/work.ts';
import { an, baglam, bul, gun, ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const adlar = (l: { title: string }[]) => l.map((t) => t.title);

test('S01 ilk açılış: 3 bugün, 3 diğer, 2 bekleyen, 3 toplantı, 4 proje, odak boş', () => {
  const s = ornek(), p = planView(s, PZT, PZT);
  assert.equal(p.open.length, 6);
  assert.deepEqual(adlar(p.day), ['Dünkü testin raporunu yaz', 'Telemetri dalını birleştir', 'Eda ile şemayı incele']);
  assert.deepEqual(adlar(p.pool), ['40 A koruma testini yap', 'CAN hattını yükte test et', 'Anten seçeneklerini karşılaştır']);
  assert.equal(openWaits(s).length, 2);
  assert.equal(meetingsOn(s, PZT).length, 3);
  assert.equal(Object.keys(s.projects).length, 4);
  assert.equal(s.app.app!.focus, null);
});

test('S02 işi bugüne almak teslim gününü değiştirmez', () => {
  const s0 = ornek(), is = bul(s0, '40 A koruma testini yap');
  const s = sirala(s0, { type: 'task.plan', id: is.id, day: PZT });
  const p = planView(s, PZT, PZT);
  assert.deepEqual([p.day.length, p.pool.length], [4, 2]);
  assert.equal(s.tasks[is.id]!.due, '2026-12-24');
});

test('S03 günü boşaltmak yalnız o günün açık işlerinden günü kaldırır', () => {
  const s0 = ornek(), is = bul(s0, '40 A koruma testini yap');
  const s = sirala(s0, { type: 'task.plan', id: is.id, day: PZT }, { type: 'day.clear', day: PZT });
  const p = planView(s, PZT, PZT);
  assert.deepEqual([p.day.length, p.pool.length], [0, 6]);
  assert.equal(meetingsOn(s, PZT).length, 3);
  assert.equal(bul(s, 'Anten seçeneklerini karşılaştır').day, gun(2));
  assert.equal(Object.values(s.tasks).filter((t) => t.due && !t.doneAt).length, 2);
});

test('S05 yeni alt başlık ve adım, sayacı tüm grupların toplamıyla değiştirir', () => {
  let s = ornek();
  const id = bul(s, '40 A koruma testini yap').id;
  assert.deepEqual(progress(s.tasks[id]!), { done: 2, total: 5 });
  s = sirala(s, { type: 'group.add', id, title: 'Ölçümler' });
  const grup = s.tasks[id]!.steps.at(-1)!;
  s = sirala(s, { type: 'step.add', id, group: grup.id, titles: ['Sonuçları kaydet'] });
  assert.deepEqual(progress(s.tasks[id]!), { done: 2, total: 6 });
  const adim = s.tasks[id]!.steps.at(-1)!.items[0]!;
  s = sirala(s, { type: 'step.done', id, step: adim.id, done: true });
  assert.deepEqual(progress(s.tasks[id]!), { done: 3, total: 6 });
});

test('S08 çarşambaya eklenen iş çarşambada durur, sonraki haftada görünmez', () => {
  const s = sirala(ornek(), { type: 'task.add', title: 'Kablo listesini çıkar', projectId: null, day: gun(2) });
  assert.ok(adlar(planView(s, gun(2), PZT).day).includes('Kablo listesini çıkar'));
  assert.ok(!adlar(planView(s, gun(9), PZT).open).includes('Kablo listesini çıkar'));
});

test('planlanmamış iş haftada görünmez, haftaya alınınca görünür', () => {
  const s0 = ornek(), is = bul(s0, 'Hata sayaçlarını kaydet');
  assert.ok(!adlar(planView(s0, PZT, PZT).open).includes(is.title));
  const s = sirala(s0, { type: 'task.plan', id: is.id, week: PZT });
  assert.ok(adlar(planView(s, PZT, PZT).pool).includes(is.title));
});

test('A01 haftası biten açık iş kendiliğinden bu haftaya düşer, kaydı değişmez', () => {
  const s = sirala(ornek(), { type: 'task.add', title: 'Günü yok', projectId: null, week: PZT }), sonraki = gun(8);
  const p = planView(s, sonraki, sonraki);
  assert.deepEqual([p.open.length, p.late.length, p.day.length, adlar(p.pool)], [7, 6, 0, ['Günü yok']]);
  assert.ok(p.open.every((t) => t.carried === 1 && t.week === gun(7)));
  assert.equal(planView(s, gun(16), gun(16)).pool[0]!.carried, 2);
  assert.equal(planView(s, PZT, sonraki).open.length, 0);
  assert.deepEqual([bul(s, 'Dünkü testin raporunu yaz').week, bul(s, 'Dünkü testin raporunu yaz').day], [PZT, PZT]);
});

/** Gecikenler: işin adı, kaç gün geciktiği, son günden mi sayıldığı. */
const gecikenler = (s: State, day: string, today = day) => planView(s, day, today).late.map((t) => [t.title, t.late!.days, t.late!.due]);

test('K28 planlanan günü geçen iş gecikenlere geçer, gecikme takvim gününden sayılır', () => {
  const s = ornek(), [rapor, dal, sema] = adlar(planView(s, PZT, PZT).day) as [string, string, string];
  assert.deepEqual(gecikenler(s, PZT), [], 'günü bugün olan gecikmez');
  assert.deepEqual(gecikenler(s, gun(1)), [[rapor, 1, false], [dal, 1, false], [sema, 1, false]], 'gece yarısı geçince');
  assert.deepEqual(gecikenler(s, gun(2)), [[rapor, 2, false], [dal, 2, false], [sema, 2, false]]);
  assert.deepEqual(gecikenler(s, gun(8)).slice(0, 3), [[rapor, 8, false], [dal, 8, false], [sema, 8, false]], 'hafta değişince de ilk gününden');
  assert.deepEqual([gecikenler(s, gun(7), gun(2)), gecikenler(s, gun(-1), gun(2)), gecikenler(s, PZT, gun(9))], [[], [], []], 'yalnız içinde bulunulan haftada');
  const biten = sirala(s, { type: 'task.done', id: bul(s, rapor).id, done: true });
  assert.deepEqual(gecikenler(biten, gun(1)).map((x) => x[0]), [dal, sema]);
});

test('K28 hangi gün seçilirse seçilsin her açık iş tek yerdedir, geçmiş gün kendi işlerini gösterir', () => {
  const s = ornek(), rapor = bul(s, 'Dünkü testin raporunu yaz').id;
  for (let i = 0; i < 7; i++) {
    const p = planView(s, gun(i), gun(4)), yerler = [...p.late, ...p.day, ...p.pool].map((t) => t.id);
    assert.deepEqual([yerler.length, new Set(yerler).size, p.open.length], [6, 6, 6], gun(i));
  }
  const gecmis = planView(s, PZT, gun(1));
  assert.deepEqual([gecmis.day.length, gecmis.late.length], [3, 0]);
  assert.equal(gecmis.day.find((t) => t.id === rapor)!.late!.days, 1, 'kendi gününde de gecikmesi yazar');
});

test('K28 günü olmayan iş son günü geçince gecikir, yeniden güne konan iş gecikmiş sayılmaz', () => {
  const s0 = ornek(), is = bul(s0, '40 A koruma testini yap'), gor = (s: State, today: string) => gecikenler(s, today).find((x) => x[0] === is.title);
  assert.equal(is.due, gun(3));
  assert.deepEqual([gor(s0, gun(3)), gor(s0, gun(4))], [undefined, [is.title, 1, true]], 'son gününde gecikmiş değildir');
  const bugun = sirala(s0, { type: 'task.plan', id: is.id, day: gun(4) });
  assert.equal(gor(bugun, gun(4)), undefined);
  assert.ok(adlar(planView(bugun, gun(4), gun(4)).day).includes(is.title));
  assert.deepEqual(gor(bugun, gun(6)), [is.title, 2, false], 'ikisi de geçtiyse planlanan günden sayılır');
  assert.equal(gor(sirala(s0, { type: 'task.plan', id: is.id, week: gun(7) }), gun(4)), undefined, 'gelecek haftaya bırakılan bu hafta görünmez');
  assert.equal(gor(sirala(s0, { type: 'task.plan', id: is.id, week: null }), gun(4)), undefined, 'yalnız projede duran da');
});

test('K28 günü kaldırılan iş gecikenlerden çıkar, sırası değişen iş gününü korur', () => {
  const s0 = ornek(), rapor = bul(s0, 'Dünkü testin raporunu yaz').id, sali = baglam(gun(8));
  const sirasi = yap(s0, { type: 'task.plan', id: rapor, before: null }, sali).state;
  assert.deepEqual([sirasi.tasks[rapor]!.week, sirasi.tasks[rapor]!.day], [PZT, PZT]);
  assert.deepEqual(gecikenler(sirasi, gun(8)).at(-1), ['Dünkü testin raporunu yaz', 8, false]);
  const { state, notice } = yap(s0, { type: 'task.plan', id: rapor, day: null }, sali);
  assert.equal(notice, 'İş bu haftada kaldı, günü kaldırıldı.');
  assert.deepEqual([state.tasks[rapor]!.week, state.tasks[rapor]!.day], [gun(7), null]);
  assert.ok(planView(state, gun(8), gun(8)).pool.some((t) => t.id === rapor && !t.carried));
});

test('K28 gecikenler çoksa ilk üç dört iş görünür, başlık bölünmez, bir tek iş için düğme çıkmaz', () => {
  /** Bloklar yalnız iş sayılarıyla kurulur. */
  const kur = (...bloklar: number[]) => bloklar.map((n) => ({ section: null, tasks: Array.from({ length: n }) })) as unknown as Parameters<typeof foremost>[0];
  const gor = (...bloklar: number[]) => { const { top, more } = foremost(kur(...bloklar)); return [top.map((b) => b.tasks.length), more]; };
  assert.deepEqual(gor(), [[], 0]);
  assert.deepEqual(gor(1, 1, 1), [[1, 1, 1], 0]);
  assert.deepEqual(gor(1, 1, 1, 1), [[1, 1, 1, 1], 0], 'dört iş yine açık durur');
  assert.deepEqual(gor(1, 1, 1, 1, 1), [[1, 1, 1], 2]);
  assert.deepEqual(gor(1, 1, 2, 1, 1), [[1, 1, 2], 2], 'iki işlik başlık dördüncü satıra kadar girer');
  assert.deepEqual(gor(1, 1, 3), [[1, 1], 3], 'sığmayan başlık bölünmeden sonraya kalır');
  assert.deepEqual(gor(5, 1, 1), [[5], 2], 'ilk başlık uzunsa tamamı görünür');
  assert.deepEqual([gor(5), gor(5, 1), gor(2, 1, 1), gor(1, 3, 1)], [[[5], 0], [[5, 1], 0], [[2, 1, 1], 0], [[1, 3, 1], 0]]);
});

test('biten iş, bittiği haftanın tamamlananlarında durur', () => {
  const sonraki = gun(8);
  const id = bul(ornek(), 'Eda ile şemayı incele').title;
  const s0 = ornek(), is = bul(s0, id);
  const { state } = yap(s0, { type: 'task.done', id: is.id, done: true }, baglam(sonraki));
  assert.deepEqual(adlar(planView(state, sonraki, sonraki).done), [id]);
  assert.equal(planView(state, PZT, sonraki).done.length, 0);
});

test('gelecek haftaya bırakılan iş bu haftadan çıkar', () => {
  const s0 = ornek(), is = bul(s0, 'Eda ile şemayı incele');
  const s = sirala(s0, { type: 'task.plan', id: is.id, week: gun(7) });
  assert.equal(planView(s, PZT, PZT).open.length, 5);
  assert.deepEqual(adlar(planView(s, gun(7), PZT).pool), [is.title]);
});

test('yeni iş listenin başına gelir', () => {
  const s0 = ornek();
  const s = sirala(s0, { type: 'task.add', title: 'Acil', projectId: projeId(s0, 'Batarya'), day: PZT });
  assert.equal(planView(s, PZT, PZT).day[0]!.title, 'Acil');
});

test('örnek hafta hangi gün açılırsa açılsın aynı dağılımla başlar', () => {
  for (let i = 0; i < 7; i++) {
    const bugun = gun(i), s = demoState({ ...baglam(), today: bugun, now: an(bugun, '09:50') });
    const plan = planView(s, bugun, bugun);
    assert.deepEqual([plan.open.length, plan.day.length, plan.pool.length], [6, 3, 3], bugun);
    assert.equal(meetingsOn(s, bugun).length, 3, bugun);
    assert.ok(Object.values(s.tasks).every((t) => (!t.due || t.due > bugun) && (!t.week || t.week === PZT)), bugun);
  }
});

test('örnek günlük önceki iş günlerini doldurur, bugünü kullanıcıya bırakır', () => {
  for (let i = 0; i < 7; i++) {
    const bugun = gun(i), s = demoState({ ...baglam(), today: bugun, now: an(bugun, '09:50') });
    const gunler = Object.values(s.workDays), isler = Object.values(s.workEntries), hepsi = [...gunler.map((x) => x.id), ...isler.map((e) => e.day)];
    assert.deepEqual([gunler.length, isler.length, new Set(hepsi).size], [4, 8, 5], bugun);
    assert.ok(hepsi.every((d) => d < bugun && weekday(d) < 5), bugun);
    assert.ok(isler.every((e) => s.projects[e.projectId!]!.name === e.projectName), 'proje bağı ve saklanan adı aynıdır');
    assert.deepEqual(['open', 'done', 'changed'].map((x) => isler.filter((e) => markOf(e) === x).length), [3, 4, 1], 'üç durum da örnekte görünür');
  }
});

test('teslimler tarih sırasıyla ve yalnız açık işler için listelenir', () => {
  const s0 = ornek(), can = bul(s0, 'CAN hattını yükte test et');
  assert.deepEqual(adlar(dueBetween(s0, PZT, gun(6))), ['40 A koruma testini yap', 'CAN hattını yükte test et']);
  assert.deepEqual(adlar(dueBetween(s0, gun(4), gun(4))), ['CAN hattını yükte test et']);
  const s1 = sirala(s0, { type: 'task.done', id: can.id, done: true }, { type: 'project.archive', id: projeId(s0, 'Batarya'), archived: true });
  assert.deepEqual(dueBetween(s1, PZT, gun(6)), []);
});

test('sonraki ayın teslimleri aralıktan ocağa geçer, ayın iki ucunu da alır, biten iş girmez', () => {
  let s = ornek();
  for (const [title, due] of [['Yılın son günü', '2026-12-31'], ['Yılbaşı', '2027-01-01'], ['Ay ortası', '2027-01-15'], ['Biten', '2027-01-20'], ['Ay sonu', '2027-01-31'], ['Şubat', '2027-02-01']] as const) {
    s = sirala(s, { type: 'task.add', title, projectId: null, week: null, due });
  }
  s = sirala(s, { type: 'task.done', id: bul(s, 'Biten').id, done: true });
  const ay = (day: string, ahead = 0) => adlar(dueBetween(s, ...monthDays(day, ahead)));
  assert.deepEqual(ay(PZT), ['40 A koruma testini yap', 'CAN hattını yükte test et', 'Yılın son günü']);
  assert.deepEqual(ay(PZT, 1), ['Yılbaşı', 'Ay ortası', 'Ay sonu']);
  assert.deepEqual([ay('2026-11-30'), ay('2026-11-30', 1)], [[], ay(PZT)], 'seçili ay boşken sonraki ay doludur');
  assert.deepEqual([ay('2027-01-31', 1), ay('2027-02-28', 1)], [['Şubat'], []]);
});

test('rafa kaldırılan projenin işleri planda görünmez, günü boşaltmak onlara dokunmaz', () => {
  const s0 = ornek(), rapor = bul(s0, 'Dünkü testin raporunu yaz').id;
  const s = sirala(s0, { type: 'project.archive', id: projeId(s0, 'Motor ECU'), archived: true });
  assert.ok(!planView(s, PZT, PZT).day.some((t) => t.id === rapor));
  const { state, about } = yap(s, { type: 'day.clear', day: PZT });
  assert.deepEqual([about, state.tasks[rapor]!.day], ['2 iş', PZT]);
});

test('yanıtı gelen konu hafta sonuna kadar bekleyenlerin altında durur, raftaki projeninki görünmez', () => {
  const s0 = ornek(), [ilk, ikinci] = openWaits(s0).map((w) => w.id) as [string, string];
  const s = sirala(s0, { type: 'wait.done', id: ilk, done: true }, { type: 'wait.done', id: ikinci, done: true });
  const adlar = (x: State, day = PZT) => answeredWaits(x, day).map((w) => w.id).sort();
  assert.deepEqual([adlar(s), adlar(s, gun(6)), adlar(s, gun(7))], [[ilk, ikinci].sort(), [ilk, ikinci].sort(), []]);
  assert.deepEqual(adlar(sirala(s, { type: 'project.archive', id: s.waits[ilk]!.projectId!, archived: true })), [ikinci]);
});

/** Motor’un CAN başlığında sırayla A, B; arasında projesiz X. Hepsi seçili günde. */
function bloklu() {
  const s0: State = { ...ornek(), tasks: {}, meetings: {} }, can = Object.values(s0.sections).find((x) => x.title === 'CAN haberleşmesi')!;
  let s = s0;
  const id: Record<string, string> = {};
  for (const [ad, sectionId] of [['B', can.id], ['X', null], ['A', can.id]] as const) {
    const r = yap(s, { type: 'task.add', title: ad, projectId: sectionId ? can.projectId : null, sectionId, day: PZT });
    s = r.state;
    id[ad] = r.created!;
  }
  return { s, can, id: id as { A: string; B: string; X: string } };
}
const gorunen = (s: State) => blocks(s, planView(s, PZT, PZT).day).map((b) => [b.section?.title ?? null, b.tasks.map((t) => t.title).join('')]);

test('aynı başlığın görevleri, ilkinin bulunduğu yerde tek blok olur', () => {
  const { s, can, id } = bloklu();
  assert.deepEqual(gorunen(s), [['CAN haberleşmesi', 'AB'], [null, 'X']]);
  assert.deepEqual(gorunen(sirala(s, { type: 'section.remove', id: can.id })), [[null, 'A'], [null, 'X'], [null, 'B']], 'başlıksız işler ayrı durur');
  assert.deepEqual(gorunen(sirala(s, { type: 'task.edit', id: id.B, sectionId: null })), [['CAN haberleşmesi', 'A'], [null, 'X'], [null, 'B']]);
});

test('Alt ve oklar bloğun içinde görevi, kenarında bloğun tamamını taşır', () => {
  const { s, id } = bloklu();
  const oynat = (x: State, t: string, yon: 1 | -1) => {
    const y = stepped(blocks(x, planView(x, PZT, PZT).day), t, yon);
    return y ? sirala(x, { type: 'task.plan', ...y }) : null;
  };
  assert.deepEqual(gorunen(oynat(s, id.A, 1)!), [['CAN haberleşmesi', 'BA'], [null, 'X']]);
  assert.deepEqual(gorunen(oynat(s, id.B, -1)!), [['CAN haberleşmesi', 'BA'], [null, 'X']]);
  assert.deepEqual(gorunen(oynat(s, id.B, 1)!), [[null, 'X'], ['CAN haberleşmesi', 'AB']]);
  assert.deepEqual(gorunen(oynat(s, id.X, -1)!), [[null, 'X'], ['CAN haberleşmesi', 'AB']]);
  assert.equal(oynat(s, id.A, -1), null);
  assert.equal(oynat(s, id.X, 1), null);
});

test('başlık bütün görevleriyle birlikte taşınır, sıraları bozulmaz', () => {
  const { s, id } = bloklu();
  const { state, notice } = yap(s, { type: 'task.plan', id: id.A, along: [id.A, id.B], day: gun(2) });
  assert.deepEqual(planView(state, gun(2), PZT).day.map((t) => t.title), ['A', 'B']);
  assert.equal(notice, '2 iş çarşamba gününe alındı.');
  assert.deepEqual(gorunen(sirala(s, { type: 'task.plan', id: id.A, along: [id.A, id.B], before: null })), [[null, 'X'], ['CAN haberleşmesi', 'AB']]);
});

test('satıra bırakılan iş nereye gider: blok içinde sıralanır, uyan bloğa katılır, uymayan bloğun önüne geçer', () => {
  const { s, can, id } = bloklu(), liste = blocks(s, planView(s, PZT, PZT).day), motor = can.projectId;
  const birak = (ids: string[], projectId: string | null, target: string | null) => landing(liste, { ids, projectId }, target);
  assert.deepEqual(birak([id.B], motor, id.A), { ids: [id.B], before: id.A }, 'kendi bloğunda yalnız sıra değişir');
  assert.deepEqual(birak(['yeni'], motor, id.B), { ids: ['yeni'], before: id.B, sectionId: can.id }, 'aynı projenin işi başlığa katılır');
  assert.deepEqual(birak([id.X], null, id.B), { ids: [id.X], before: id.B, sectionId: can.id }, 'projesiz iş de katılır');
  assert.deepEqual(birak(['yeni'], 'baska', id.B), { ids: ['yeni'], before: id.A }, 'başka projenin işi bloğu bölmez');
  assert.deepEqual(birak(['yeni'], motor, id.X), { ids: ['yeni'], before: id.X }, 'tek duran satır başlık değiştirmez');
  assert.deepEqual(birak([id.B], motor, null), { ids: [id.A, id.B], before: null }, 'bloktan çıkamayan satır bloğu yanında götürür');
  assert.deepEqual(birak([id.A, id.B], motor, id.X), { ids: [id.A, id.B], before: id.X }, 'başlık satırından tutulan bloğun tamamı');
  assert.deepEqual([birak([id.X], null, id.X), birak([id.A, id.B], motor, id.B)], [null, null], 'kendi üstüne bırakmak bir şey yapmaz');
});

test('sıralamak devreden işin kaç haftadır beklediğini unutturmaz', () => {
  const { s, id } = bloklu(), once = sirala(s, { type: 'task.plan', id: id.X, week: gun(-7) });
  const sonra = sirala(once, { type: 'task.plan', id: id.X, before: null });
  assert.equal(planView(sonra, PZT, PZT).pool.find((t) => t.id === id.X)!.carried, 1);
});

test('günün toplantıları katılınana kadar görev gibi bekler, katılınca haftanın bitenlerine geçer', () => {
  const s0 = ornek(), adlar = (s: State, day = PZT, today = PZT) => toAttend(s, day, today).map((m) => m.title);
  assert.deepEqual(adlar(s0), ['Batarya toplantısı', 'CAN test sonuçları', 'Tasarım incelemesi']);
  const m = Object.values(s0.meetings).find((x) => x.title === 'CAN test sonuçları')!;
  const s = sirala(s0, { type: 'meeting.attend', id: m.id, day: PZT, done: true });
  assert.deepEqual(adlar(s), ['Batarya toplantısı', 'Tasarım incelemesi']);
  assert.deepEqual(attendedIn(s, gun(3)).map((x) => [x.title, x.day]), [['CAN test sonuçları', PZT]]);
  assert.deepEqual(adlar(s0, PZT, gun(3)), ['Batarya toplantısı', 'CAN test sonuçları', 'Tasarım incelemesi'], 'aynı haftanın geçen gününde sorulur');
  assert.deepEqual(adlar(s0, PZT, gun(7)), [], 'geçen haftanınki sorulmaz');
});

test('haftanın diğer toplantıları gün gün listelenir, yarın her zaman içindedir', () => {
  const s = ornek(), gunler = (day: string, today: string) => otherDays(s, day, today).map((g) => [g.day, g.meetings.map((m) => m.title).join()]);
  assert.deepEqual(gunler(PZT, PZT), [[gun(1), 'Akım limiti kontrolü'], [gun(2), 'Anten seçimi'], [gun(3), 'Sürüm planı'], [gun(4), 'Kart revizyonu']]);
  assert.deepEqual(gunler(gun(2), gun(1)).map((g) => g[0]), [gun(1), gun(3), gun(4)], 'geçmiş gün yok, seçili gün kendi yerinde');
  const pazartesi = sirala(s, { type: 'meeting.add', title: 'Yeni hafta', projectId: null, day: gun(7), start: 600, duration: 30 });
  assert.deepEqual(otherDays(pazartesi, gun(6), gun(6)).map((g) => g.day), [gun(7)], 'pazar günü yarın, gelecek haftadadır');
  assert.deepEqual(gunler(PZT, gun(9)).map((g) => g[0]), [gun(1), gun(2), gun(3), gun(4)], 'geçen haftaya bakınca hepsi');
});

// Hızlı ekle'de tek tarih. 15 Aralık 2025 pazartesidir.
const EKLENEN = '2025-12-15', CMT = '2025-12-20';
/** Hızlı ekle'ye yazılıp eklenmiş görev ve o günkü planı. */
function eklenen(bugun: string, istek: Wish, yazilan = 'Kablo demetini çiz') {
  const said = parseQuick(yazilan, { today: bugun, projects: [] }), slot = slotOf(bugun, { said, ...istek });
  const { state, created } = yap(demoState({ ...baglam(bugun) }), { type: 'task.add', title: said.title, projectId: null, day: slot.day, week: slot.week, due: slot.due }, baglam(bugun)), id = created!;
  /** O gün görevin durduğu yer. */
  const yeri = (gun: string) => {
    const p = planView(state, gun, gun);
    return (['late', 'day', 'pool'] as const).find((k) => p[k].some((t) => t.id === id)) ?? null;
  };
  return { ...slot, yeri, gec: (gun: string) => planned(state.tasks[id]!, gun).late, kayit: state.tasks[id]! };
}

test('yeni görevin son günü: işin teslimi bu takvim haftasındaysa bugün, değilse ya da yoksa bu haftanın cumartesisi', () => {
  for (const [teslim, son] of [['2025-12-16', EKLENEN], ['2025-12-18', EKLENEN], ['2025-12-22', CMT], ['2025-12-30', CMT], [null, CMT]] as const) {
    const g = eklenen(EKLENEN, { issueDue: teslim });
    assert.deepEqual([g.due, g.day, g.week, g.auto], [son, son === EKLENEN ? EKLENEN : null, EKLENEN, true], teslim ?? 'tarihsiz');
    assert.equal(g.yeri(EKLENEN), son === EKLENEN ? 'day' : 'pool');
  }
  // Hafta kayan yedi gün değildir: perşembe eklenen görevde pazar bu haftadır, pazartesi gelecek hafta.
  assert.deepEqual(['2025-12-20', '2025-12-21', '2025-12-22'].map((x) => defaultDue('2025-12-18', x)), ['2025-12-18', '2025-12-18', CMT]);
});

test('kendiliğinden geçmiş bir gün konmaz: cumartesi, pazar, geçmiş teslim ve yıl geçişi', () => {
  assert.equal(defaultDue('2025-12-20'), '2025-12-20', 'cumartesi eklenen görev bugüne kalır');
  for (const teslim of [null, '2025-12-10', '2025-12-21', '2025-12-22', '2026-02-01']) assert.equal(defaultDue('2025-12-21', teslim), '2025-12-21', 'pazar günü cumartesi geçmiştir');
  assert.deepEqual([defaultDue(EKLENEN, '2025-12-14'), defaultDue(EKLENEN, '2024-01-02')], [EKLENEN, EKLENEN], 'teslimi geçen iş bugüne gelir');
  assert.deepEqual(['2026-01-01', '2026-01-04', '2026-01-05', null].map((x) => defaultDue('2025-12-29', x)), ['2025-12-29', '2025-12-29', '2026-01-03', '2026-01-03']);
  // Elli yıl boyunca hiçbir günde geçmişe ya da bir haftadan ileriye düşmez.
  for (let g = '2025-01-01'; g < '2075-01-01'; g = addDays(g, 1)) {
    const son = defaultDue(g);
    if (son < g || son > addDays(g, 5)) assert.fail(`${g} için ${son}`);
  }
});

test('elle seçilen ve kaldırılan tarih cümleden, cümledeki tarih formun açıldığı yerden önce gelir', () => {
  const HAFTAYA = '2025-12-22', CAR = '2025-12-17';
  const bak = (istek: Wish, yazilan?: string) => { const { due, day, week, auto } = eklenen(EKLENEN, istek, yazilan); return [due, day, week, auto]; };
  assert.deepEqual(bak({ own: '2026-03-10', issueDue: '2025-12-16' }), ['2026-03-10', null, EKLENEN, false], 'bilerek seçilen ileri tarih cumartesiye çekilmez, görev bu haftada bekler');
  assert.deepEqual(bak({ own: EKLENEN }), [EKLENEN, EKLENEN, EKLENEN, false]);
  assert.deepEqual(bak({ own: '', issueDue: '2025-12-16' }, 'yarın kablo demetini çiz'), [null, null, EKLENEN, false], 'kaldırılan tarihi ne iş ne cümle geri getirir, gizli bir gün de kalmaz');
  assert.deepEqual(bak({ issueDue: '2025-12-16' }, 'raporu cumaya kadar yaz'), ['2025-12-19', null, EKLENEN, false]);
  assert.deepEqual(bak({ issueDue: '2025-12-16' }, 'yarın kablo demetini çiz'), ['2025-12-16', '2025-12-16', EKLENEN, false]);
  assert.deepEqual(bak({ own: '2025-12-19' }, 'yarın kablo demetini çiz'), ['2025-12-19', '2025-12-16', EKLENEN, false], 'cümlede yazan gün yine geçerlidir');
  assert.deepEqual(bak({ own: EKLENEN }, 'yarın kablo demetini çiz'), [EKLENEN, EKLENEN, EKLENEN, false], 'gün son günden sonraysa son gün belirler');
  assert.deepEqual(bak({}, 'haftaya salı kablo demetini çiz'), ['2025-12-23', '2025-12-23', HAFTAYA, false]);
  assert.deepEqual(bak({}, 'haftaya kablo demetini çiz'), ['2025-12-27', null, HAFTAYA, true]);
  assert.deepEqual(bak({ own: '' }, 'haftaya kablo demetini çiz'), [null, null, HAFTAYA, false]);

  // Formun açıldığı yer: seçili gün, gelecek hafta ve geride kalan günler.
  assert.deepEqual(bak({ day: CAR, issueDue: '2025-12-16' }), [CAR, CAR, EKLENEN, false]);
  assert.deepEqual(bak({ day: CAR }, 'raporu cumaya kadar yaz'), ['2025-12-19', null, EKLENEN, false], 'görev çarşambadan sonra gecikmiş görünmesin');
  assert.deepEqual(bak({ day: CAR, own: '2025-12-19' }), ['2025-12-19', null, EKLENEN, false]);
  assert.deepEqual(bak({ day: CAR }, 'haftaya kablo demetini çiz'), ['2025-12-27', null, HAFTAYA, true]);
  assert.deepEqual(bak({ week: HAFTAYA, issueDue: '2025-12-16' }), ['2025-12-27', null, HAFTAYA, true]);
  assert.deepEqual(bak({ week: HAFTAYA, own: '2025-12-18' }), ['2025-12-18', null, EKLENEN, false], 'son gün o haftadan önceyse görev daha erken görünür');
  assert.deepEqual(bak({ week: '2026-01-05', own: '2025-12-23' }), ['2025-12-23', null, HAFTAYA, false]);
  assert.deepEqual([bak({ week: '2025-12-08' }), bak({ day: '2025-12-12' }), bak({ week: EKLENEN })], Array(3).fill([CMT, null, EKLENEN, true]), 'geçmişe görev konmaz');
});

test('yeni görev görünen son gününden önce gecikmez, tarihi kaldırılan hiç gecikmez ve listeden düşmez', () => {
  const cumartesi = eklenen(EKLENEN, {}), bugun = eklenen(EKLENEN, { issueDue: '2025-12-18' }), tarihsiz = eklenen(EKLENEN, { own: '', issueDue: '2025-12-18' }), ileri = eklenen(EKLENEN, { own: '2026-01-08' });
  assert.deepEqual([bugun.yeri(EKLENEN), bugun.yeri('2025-12-16'), bugun.gec('2025-12-16')], ['day', 'late', { days: 1, due: false }]);
  for (let i = 0; i < 6; i++) assert.deepEqual([cumartesi.yeri(addDays(EKLENEN, i)), cumartesi.gec(addDays(EKLENEN, i))], ['pool', null]);
  assert.deepEqual([cumartesi.yeri('2025-12-21'), cumartesi.gec('2025-12-22')], ['late', { days: 2, due: true }]);
  for (let i = 0; i < 40; i++) assert.deepEqual([tarihsiz.yeri(addDays(EKLENEN, i)), tarihsiz.gec(addDays(EKLENEN, i))], ['pool', null], `${i} gün sonra`);
  assert.deepEqual([ileri.yeri('2025-12-20'), ileri.yeri('2026-01-08'), ileri.yeri('2026-01-09')], ['pool', 'pool', 'late']);
  assert.deepEqual([tarihsiz.kayit.due, tarihsiz.kayit.day, tarihsiz.kayit.week], [null, null, EKLENEN]);
});
