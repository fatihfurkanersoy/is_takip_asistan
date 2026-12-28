import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Command } from '../../src/core/commands.ts';
import { applyChanges, revert, type State } from '../../src/core/model.ts';
import { answeredWaits, attendedIn, blocks, defaultDue, dueBetween, foremost, landing, openWaits, otherTasks, planned, planView, progress, slotOf, stepped, toAttend, type Wish } from '../../src/core/plan.ts';
import { meetingsOn, otherDays } from '../../src/core/calendar.ts';
import { addDays, monthDays, weekday } from '../../src/core/dates.ts';
import { parseQuick } from '../../src/core/quick.ts';
import { demoState } from '../../src/core/demo.ts';
import { markOf } from '../../src/core/time-view.ts';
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

test('K54 yeni iş grubunda teslimine göre yerleşir: önce bugün bitenler, sonra haftanın teslimleri, en son esnek işler', () => {
  const ekle = (title: string, more: { day?: string; due?: string; week?: string | null } = {}): Command => ({ type: 'task.add', title, projectId: null, ...more });
  const s = sirala(ornek(), ekle('Bugün biter', { day: PZT, due: PZT }), ekle('Bugün yapılır', { day: PZT }), ekle('Cuma biter', { due: gun(4) }), ekle('Salı biter', { due: gun(1) }), ekle('Esnek'), ekle('Perşembeye konan', { day: gun(3) }));
  const p = planView(s, PZT, PZT);
  assert.deepEqual(adlar(p.day), ['Bugün biter', 'Bugün yapılır', 'Dünkü testin raporunu yaz', 'Telemetri dalını birleştir', 'Eda ile şemayı incele'], 'eşit olanların en yenisi üsttedir');
  assert.deepEqual(adlar(p.pool), ['Salı biter', '40 A koruma testini yap', 'Cuma biter', 'CAN hattını yükte test et', 'Anten seçeneklerini karşılaştır', 'Perşembeye konan', 'Esnek']);
  // Sıra yalnız yerleşirken belirlenir. Aynı gruba birlikte eklenenler seçildikleri sırada kalır.
  const [ilk] = [bul(s, 'Esnek')];
  const elle = sirala(s, { type: 'task.plan', id: ilk.id, before: bul(s, 'Salı biter').id });
  assert.deepEqual(adlar(planView(elle, PZT, PZT).pool).slice(0, 2), ['Esnek', 'Salı biter'], 'elle konan yer korunur');
  const sonra = sirala(elle, ekle('Çarşamba biter', { due: gun(2) }), { type: 'task.edit', id: ilk.id, title: 'Esnek iş' });
  assert.deepEqual(adlar(planView(sonra, PZT, PZT).pool).slice(0, 4), ['Esnek iş', 'Salı biter', 'Çarşamba biter', '40 A koruma testini yap'], 'yeni gelen iş, elle dizileni bozmadan araya girer');
});

test('K54 iş başka gruba geçince orada teslimine göre yerleşir, son günü değişince yeri de değişir; tarih yazılmaz', () => {
  const s0 = sirala(ornek(), { type: 'task.add', title: 'Bugün biter', projectId: null, day: PZT, due: PZT });
  const testi = bul(s0, '40 A koruma testini yap').id, anten = bul(s0, 'Anten seçeneklerini karşılaştır').id, can = bul(s0, 'CAN hattını yükte test et').id;
  const gunu = sirala(s0, { type: 'task.plan', id: anten, day: PZT }, { type: 'task.plan', id: testi, day: PZT });
  assert.deepEqual(adlar(planView(gunu, PZT, PZT).day).slice(0, 3), ['Bugün biter', '40 A koruma testini yap', 'Anten seçeneklerini karşılaştır']);
  assert.equal(gunu.tasks[anten]!.due, null);
  const erken = yap(s0, { type: 'task.edit', id: can, due: gun(2) }).state;
  assert.deepEqual(adlar(planView(erken, PZT, PZT).pool).slice(0, 2), ['CAN hattını yükte test et', '40 A koruma testini yap']);
  const tarihsiz = sirala(erken, { type: 'task.edit', id: can, due: null });
  assert.deepEqual(adlar(planView(tarihsiz, PZT, PZT).pool), ['40 A koruma testini yap', 'Anten seçeneklerini karşılaştır', 'CAN hattını yükte test et'], 'güne konan iş esnek işten önce gelir');
  // Aynı grupta günü değişen ya da plandan çıkan iş sırasını korur.
  const carsamba = sirala(s0, { type: 'task.plan', id: can, before: testi }, { type: 'task.plan', id: can, day: gun(2) });
  assert.deepEqual(adlar(planView(carsamba, PZT, PZT).pool)[0], 'CAN hattını yükte test et');
  assert.equal(sirala(s0, { type: 'task.plan', id: can, week: null }).tasks[can]!.pos, s0.tasks[can]!.pos);
});

test('K54 birlikte taşınan başlık yeni grubuna sırası bozulmadan girer', () => {
  const s0 = ornek(), baslik = Object.values(s0.sections)[0]!, ekle = (title: string, due: string | null): Command => ({ type: 'task.add', title, projectId: baslik.projectId, sectionId: baslik.id, due });
  const s = sirala(s0, ekle('İkinci', null), ekle('Birinci', gun(4)), { type: 'task.add', title: 'Bugün biter', projectId: null, day: PZT, due: PZT });
  const along = [bul(s, 'Birinci').id, bul(s, 'İkinci').id];
  assert.deepEqual(adlar(planView(sirala(s, { type: 'task.plan', id: along[0]!, along, day: PZT }), PZT, PZT).day).slice(0, 4), ['Bugün biter', 'Birinci', 'İkinci', 'Dünkü testin raporunu yaz']);
});

test('K54 son günü bugün olan iş, günü yazılmamış olsa da Bugün’dedir; günü boşaltmak onu taşımaz', () => {
  const s = sirala(ornek(), { type: 'task.add', title: 'Perşembe biter', projectId: null, due: gun(3) }), id = bul(s, 'Perşembe biter').id;
  const yeri = (day: string, today: string) => { const p = planView(s, day, today); return (['late', 'day', 'pool'] as const).find((k) => p[k].some((t) => t.id === id)); };
  assert.deepEqual([yeri(PZT, PZT), yeri(gun(3), PZT), yeri(gun(3), gun(3)), yeri(gun(4), gun(3)), yeri(gun(4), gun(4)), yeri(gun(3), gun(4))], ['pool', 'day', 'day', 'pool', 'late', 'day']);
  assert.equal(s.tasks[id]!.day, null, 'kayda gün yazılmaz');
  assert.throws(() => yap(s, { type: 'day.clear', day: gun(3) }, baglam(gun(3))), /boşaltılacak iş yok/);
});

test('K55 diğer işler: gelecek haftalar, planlanmamışlar ve son günü olmayanlar, her iş bir kez', () => {
  const gor = (s: State, today = PZT) => { const { ahead, loose, undated } = otherTasks(s, today); return [adlar(ahead), adlar(loose), adlar(undated)]; };
  const s0 = ornek(), [ileri, plansiz, tarihsiz] = gor(s0) as [string[], string[], string[]];
  assert.deepEqual([ileri.length, plansiz.length], [0, 8]);
  assert.deepEqual(tarihsiz, ['Dünkü testin raporunu yaz', 'Telemetri dalını birleştir', 'Eda ile şemayı incele', 'Anten seçeneklerini karşılaştır'], 'son günü olan ikisi burada yazmaz');
  const s = sirala(s0,
    { type: 'task.add', title: 'Üç hafta sonra', projectId: null, week: gun(21) }, { type: 'task.add', title: 'Gelecek cuma', projectId: null, day: gun(11) },
    { type: 'task.add', title: 'Gelecek hafta', projectId: null, week: gun(7) }, { type: 'task.add', title: 'Plansız ama tarihli', projectId: null, week: null, due: gun(40) },
    { type: 'task.done', id: bul(s0, plansiz[0]!).id, done: true }, { type: 'project.archive', id: projeId(s0, 'Batarya'), archived: true });
  const [ahead, loose, undated] = gor(s) as [string[], string[], string[]];
  assert.deepEqual(ahead, ['Gelecek cuma', 'Gelecek hafta', 'Üç hafta sonra']);
  assert.deepEqual([loose[0], loose.length], ['Plansız ama tarihli', 6], 'biten iş ve raftaki proje görünmez');
  const hepsi = [...ahead, ...loose, ...undated];
  assert.equal(new Set(hepsi).size, hepsi.length);
  assert.deepEqual(gor(s, gun(7))[0], ['Üç hafta sonra'], 'haftası gelen iş haftalık listeye geçer');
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
    assert.deepEqual(['open', 'hand', 'changed'].map((x) => isler.filter((e) => markOf(e, {}) === x).length), [3, 4, 1], 'üç durum da örnekte görünür');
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
  assert.deepEqual(gunler(PZT, PZT), [[gun(1), 'Akım limiti kontrolü'], [gun(2), 'Anten seçimi'], [gun(3), 'Sürüm planı'], [gun(4), 'Kart revizyonu'], [gun(5), ''], [gun(6), '']], 'toplantısı olmayan gün de yazar');
  assert.deepEqual(gunler(gun(2), gun(1)).map((g) => g[0]), [gun(1), gun(3), gun(4), gun(5), gun(6)], 'geçmiş gün yok, seçili gün kendi yerinde');
  const pazartesi = sirala(s, { type: 'meeting.add', title: 'Yeni hafta', projectId: null, day: gun(7), start: 600, duration: 30 });
  assert.deepEqual(otherDays(pazartesi, gun(6), gun(6)).map((g) => g.day), [gun(7)], 'pazar günü yarın, gelecek haftadadır');
  assert.deepEqual(gunler(PZT, gun(9)).map((g) => g[0]), [gun(1), gun(2), gun(3), gun(4), gun(5), gun(6)], 'geçen haftaya bakınca hepsi');
});

// Hızlı ekle'de tek tarih. 15 Aralık 2025 pazartesidir.
const EKLENEN = '2025-12-15', CMT = '2025-12-20';
/** Hızlı ekle'ye yazılıp eklenmiş görev ve o günkü planı. */
function eklenen(bugun: string, istek: Wish, yazilan = 'Kablo demetini çiz') {
  const said = parseQuick(yazilan, { today: bugun, projects: [] }), slot = slotOf(bugun, { said, ...istek });
  const { state, created } = yap(demoState({ ...baglam(bugun) }), { type: 'task.add', title: said.title, projectId: null, ...slot }, baglam(bugun)), id = created!;
  /** O gün görevin durduğu yer. */
  const yeri = (gun: string) => {
    const p = planView(state, gun, gun);
    return (['late', 'day', 'pool'] as const).find((k) => p[k].some((t) => t.id === id)) ?? null;
  };
  return { ...slot, yeri, gec: (gun: string) => planned(state.tasks[id]!, gun).late, kayit: state.tasks[id]!, state, id };
}

test('yeni görevin kendiliğinden gelen tarihi: işin teslimi bu takvim haftasındaysa bugün, değilse ya da yoksa bu haftanın cumartesisi', () => {
  for (const [teslim, son] of [['2025-12-16', EKLENEN], ['2025-12-18', EKLENEN], ['2025-12-22', CMT], ['2025-12-30', CMT], [null, CMT]] as const) {
    const g = eklenen(EKLENEN, { issueDue: teslim });
    assert.deepEqual([g.autoDue, g.due, g.day, g.week], [son, null, son === EKLENEN ? EKLENEN : null, EKLENEN], teslim ?? 'tarihsiz');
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
  /** Formda görünen tarih, günü, haftası ve tarihi Asistan’ın koyup koymadığı. */
  const bak = (istek: Wish, yazilan?: string) => { const { due, autoDue, day, week } = eklenen(EKLENEN, istek, yazilan); return [due ?? autoDue, day, week, !!autoDue]; };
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

test('K56 Asistan’ın koyduğu tarih son gün değildir: iş gecikmez, listeden düşmez, takvime girmez', () => {
  const cumartesi = eklenen(EKLENEN, {}), bugun = eklenen(EKLENEN, { issueDue: '2025-12-18' }), tarihsiz = eklenen(EKLENEN, { own: '', issueDue: '2025-12-18' });
  assert.deepEqual([bugun.yeri(EKLENEN), cumartesi.yeri(EKLENEN), tarihsiz.yeri(EKLENEN)], ['day', 'pool', 'pool']);
  for (const [ad, g] of Object.entries({ cumartesi, bugun, tarihsiz })) {
    for (let i = 1; i < 40; i++) assert.deepEqual([g.yeri(addDays(EKLENEN, i)), g.gec(addDays(EKLENEN, i))], ['pool', null], `${ad}, ${i} gün sonra`);
    const sonra = planView(g.state, '2025-12-22', '2025-12-22').pool.find((t) => t.id === g.id)!;
    assert.deepEqual([sonra.carried, sonra.day, sonra.week], [1, null, '2025-12-22'], `${ad} yeni haftada “Geçen haftadan” yazar`);
    assert.deepEqual([g.kayit.due, g.kayit.week], [null, EKLENEN], 'kayıt değişmez');
    assert.ok(!dueBetween(g.state, EKLENEN, '2026-02-01').some((t) => t.id === g.id), `${ad} teslim değildir`);
  }
  // Haftalık listede zaten görünen iş “son günü olmayanlar”da yinelenmez. Tarihini kullanıcının kaldırdığı oradadır.
  assert.deepEqual([cumartesi, bugun, tarihsiz].map((g) => otherTasks(g.state, EKLENEN).undated.some((t) => t.id === g.id)), [false, false, true]);
});

test('K56 yazılan ve seçilen tarih geçince iş gecikir, Asistan’ın koyacağıyla aynı gün olsa da', () => {
  const secilen = eklenen(EKLENEN, { own: CMT }), yazilan = eklenen(EKLENEN, {}, 'kabloyu cumaya kadar çiz'), gunlu = eklenen(EKLENEN, { day: '2025-12-17' }), ileri = eklenen(EKLENEN, { own: '2026-01-08' });
  const bak = (g: typeof ileri, ...gunler: string[]) => gunler.map((x) => [g.yeri(x), g.gec(x)?.days ?? 0]);
  assert.deepEqual(bak(secilen, '2025-12-19', CMT, '2025-12-21', '2025-12-22'), [['pool', 0], ['day', 0], ['late', 1], ['late', 2]]);
  assert.deepEqual(bak(yazilan, '2025-12-19', CMT), [['day', 0], ['late', 1]]);
  assert.deepEqual(bak(gunlu, '2025-12-17', '2025-12-18'), [['day', 0], ['late', 1]], 'başka güne eklenen iş o günündür');
  assert.deepEqual(bak(ileri, CMT, '2026-01-08', '2026-01-09'), [['pool', 0], ['day', 0], ['late', 1]]);
  assert.deepEqual([secilen, yazilan, gunlu, ileri].map((g) => g.kayit.autoDue), [null, null, null, null]);
});

test('K56 kullanıcı güne koyunca ya da son gün seçince tarih onundur, yalnız sırası değişen iş esnek kalır', () => {
  const YARIN = '2025-12-16', { state, id } = eklenen(EKLENEN, { issueDue: '2025-12-18' }), sonraki = Object.values(state.tasks).find((t) => t.id !== id && !t.doneAt)!.id;
  const bak = (komut: Command, bugun = EKLENEN) => { const s = yap(state, komut, baglam(bugun)).state; return [s.tasks[id]!.autoDue, planned(s.tasks[id]!, '2025-12-18').late]; };
  assert.deepEqual(bak({ type: 'task.plan', id, day: EKLENEN, before: sonraki }), [EKLENEN, null], 'Bugün’ün içinde yer değiştirmek plan değildir');
  assert.deepEqual(bak({ type: 'task.plan', id, day: null }), [EKLENEN, null]);
  assert.deepEqual(bak({ type: 'task.plan', id, day: YARIN }), [null, { days: 2, due: false }]);
  assert.deepEqual(bak({ type: 'task.edit', id, due: EKLENEN }), [null, { days: 3, due: false }], 'aynı gün seçilse de');
  assert.deepEqual(bak({ type: 'task.edit', id, title: 'Yeni ad', due: null }), [EKLENEN, null], 'adı değişen iş esnek kalır');
  // Günü geçmiş iş yeniden bugüne alınırsa o gün artık kullanıcınındır.
  assert.deepEqual(bak({ type: 'task.plan', id, day: YARIN }, YARIN), [null, { days: 2, due: false }]);
});

test('son gün ertelenince iş eski gününden gecikmez: pazartesi eklenen, salı cumaya bırakılan iş cumartesi bir gün gecikir', () => {
  const [SAL, CUM, SON] = [1, 4, 5].map((n) => addDays(EKLENEN, n)) as [string, string, string];
  const ertele = (g: { state: State; id: string }, due: string | null, bugun = SAL) => yap(g.state, { type: 'task.edit', id: g.id, due }, baglam(bugun));
  const nerede = (s: State, id: string, gun: string) => { const p = planView(s, gun, gun); return (['late', 'day', 'pool'] as const).find((k) => p[k].some((t) => t.id === id)) ?? null; };
  // Asistan’ın koyduğu gün, bugün biten iş ve bugüne eklenen iş: üçünde de formda tek tarih görünür.
  for (const [ad, istek] of Object.entries({ kendiliginden: { issueDue: SAL }, bugunBiten: { own: EKLENEN }, buguneEklenen: { day: EKLENEN } })) {
    const g = eklenen(EKLENEN, istek), { state: s, changes } = ertele(g, CUM), t = s.tasks[g.id]!;
    assert.deepEqual([g.kayit.day, t.due, t.day, t.week], [EKLENEN, CUM, null, EKLENEN], ad);
    assert.deepEqual([SAL, CUM, SON].map((gun) => nerede(s, g.id, gun)), ['pool', 'day', 'late'], ad);
    assert.deepEqual(planned(t, SON).late, { days: 1, due: true }, ad);
    assert.deepEqual(applyChanges(s, revert(s, changes)).tasks[g.id], g.kayit, 'geri alınca eski günü döner');
    const bitti = sirala(s, { type: 'task.done', id: g.id, done: true }), acildi = yap(bitti, { type: 'task.done', id: g.id, done: false }, baglam(SAL)).state;
    assert.equal(planned(acildi.tasks[g.id]!, CUM).late, null, 'yeniden açılınca eski gün geri gelmez');
    assert.equal(planned(ertele(g, null).state.tasks[g.id]!, SON).late, null, 'tarihi kaldırılan iş de gecikmez');
  }
  // Kullanıcının ayrıca seçtiği gün son günden ayrıdır, tarih değişince yerinde durur.
  const plan = eklenen(EKLENEN, { own: CUM }), secili = yap(plan.state, { type: 'task.plan', id: plan.id, day: SAL }, baglam(EKLENEN)).state;
  const sonra = ertele({ state: secili, id: plan.id }, addDays(CUM, 7)).state.tasks[plan.id]!;
  assert.deepEqual([sonra.day, planned(sonra, CUM).late], [SAL, { days: 3, due: false }]);
  // Gelecek haftanın bir gününe eklenen iş öne çekilince bu haftada görünür.
  const ileri = eklenen(EKLENEN, { day: addDays(CUM, 7) }), one = ertele(ileri, CUM).state.tasks[ileri.id]!;
  assert.deepEqual([ileri.kayit.week, one.week, one.day], [addDays(EKLENEN, 7), EKLENEN, null]);
});

test('günü seçilmeden gelecek haftaya konan işin son günü öne çekilince iş de öne gelir: bugün Bugün’de, yarın Gecikenler’dedir', () => {
  const HAFTAYA = '2025-12-22', [SAL, CUM, SON] = [1, 4, 5].map((n) => addDays(EKLENEN, n)) as [string, string, string];
  const sec = (s: State, id: string, due: string | null, bugun = EKLENEN) => yap(s, { type: 'task.edit', id, due }, baglam(bugun));
  const nerede = (s: State, id: string, gun: string) => { const p = planView(s, gun, gun); return (['late', 'day', 'pool'] as const).find((k) => p[k].some((t) => t.id === id)) ?? null; };
  // Cümlede yazan hafta, formun açıldığı hafta ve listede gelecek haftaya bırakılan iş: üçünde de seçilmiş bir gün yoktur.
  const birakilan = eklenen(EKLENEN, { own: '' }), sonraya = yap(birakilan.state, { type: 'task.plan', id: birakilan.id, week: HAFTAYA }, baglam(EKLENEN)).state;
  const isler: [string, State, string][] = [['cümlede', { own: undefined }, 'Haftaya raporu yaz'], ['büyük harfle', {}, 'HAFTAYA RAPORU YAZ'], ['formda', { week: HAFTAYA }, 'Raporu yaz'], ['tarihsiz', { own: '', week: HAFTAYA }, 'Raporu yaz']]
    .map(([ad, istek, yazilan]) => { const g = eklenen(EKLENEN, istek as Wish, yazilan as string); return [ad as string, g.state, g.id]; });
  for (const [ad, s0, id] of [...isler, ['listeden', sonraya, birakilan.id] as (typeof isler)[number]]) {
    const once = s0.tasks[id]!;
    assert.deepEqual([once.week, once.day, nerede(s0, id, EKLENEN)], [HAFTAYA, null, null], ad);
    const { state: s, changes } = sec(s0, id, EKLENEN), t = s.tasks[id]!;
    assert.deepEqual([t.due, t.day, t.week], [EKLENEN, null, EKLENEN], ad);
    assert.deepEqual([EKLENEN, SAL, HAFTAYA].map((gun) => nerede(s, id, gun)), ['day', 'late', 'late'], ad);
    assert.deepEqual(planned(t, SAL).late, { days: 1, due: true }, ad);
    assert.ok(!otherTasks(s, EKLENEN).ahead.some((x) => x.id === id), 'Diğer işler’de ikinci kez durmaz');
    assert.deepEqual(applyChanges(s, revert(s, changes)).tasks[id], once, 'geri alınca eski haftasına döner');

    // Bu haftanın başka günü, geçmiş bir gün, kendi haftası ve daha ilerisi.
    assert.deepEqual([EKLENEN, CUM, SON].map((gun) => nerede(sec(s0, id, CUM).state, id, gun)), ['pool', 'day', 'late'], ad);
    assert.deepEqual(planned(sec(s0, id, '2025-12-12').state.tasks[id]!, EKLENEN), { ...once, due: '2025-12-12', autoDue: null, dueSetAt: an(EKLENEN), pos: sec(s0, id, '2025-12-12').state.tasks[id]!.pos, week: EKLENEN, carried: 0, late: { days: 3, due: true } }, ad);
    for (const son of ['2025-12-25', '2026-03-10', null]) assert.deepEqual([sec(s0, id, son).state.tasks[id]!.week, nerede(sec(s0, id, son).state, id, EKLENEN)], [HAFTAYA, null], `${ad}, ${son ?? 'tarihsiz'}`);

    // Öne alınıp yeniden ertelenen iş bu haftada bekler, eski tarihinden gecikmez. Tarihi kalkınca da listede kalır.
    const ertelenen = sec(s, id, '2025-12-25', SAL).state;
    assert.deepEqual([SAL, SON, '2025-12-25', '2025-12-26'].map((gun) => nerede(ertelenen, id, gun)), ['pool', 'pool', 'day', 'late'], ad);
    assert.deepEqual([SAL, HAFTAYA].map((gun) => nerede(sec(s, id, null, SAL).state, id, gun)), ['pool', 'pool'], ad);
    // Hafta değişince “gelecek hafta” bu haftadır, seçilen gün yine Bugün’dedir.
    assert.deepEqual([HAFTAYA, '2025-12-23'].map((gun) => nerede(sec(s0, id, HAFTAYA, HAFTAYA).state, id, gun)), ['day', 'late'], ad);
  }
});

test('son gün öne çekilince kullanıcının seçtiği gün ve plandan çıkardığı iş yerinde durur', () => {
  const CAR = '2025-12-24', g = eklenen(EKLENEN, {}, 'haftaya raporu yaz'), sec = (s: State, due: string | null) => yap(s, { type: 'task.edit', id: g.id, due }, baglam(EKLENEN)).state.tasks[g.id]!;
  const gunlu = yap(g.state, { type: 'task.plan', id: g.id, day: CAR }, baglam(EKLENEN)).state;
  assert.deepEqual([sec(gunlu, EKLENEN)].map((t) => [t.day, t.week, planned(t, '2025-12-16').late]), [[CAR, '2025-12-22', null]], 'gün kullanıcınındır, K56');
  const plansiz = yap(g.state, { type: 'task.plan', id: g.id, week: null }, baglam(EKLENEN)).state;
  assert.deepEqual([sec(plansiz, EKLENEN)].map((t) => [t.day, t.week]), [[null, null]], 'yalnız projede duran iş kendiliğinden plana girmez');
  // Geçen haftadan kalan işin ilk haftası unutulmaz: kaç haftadır beklediği yine yazar.
  const eski = eklenen('2025-12-08', {}), sonra = yap(eski.state, { type: 'task.edit', id: eski.id, due: EKLENEN }, baglam(EKLENEN)).state.tasks[eski.id]!;
  assert.deepEqual([sonra.week, planned(sonra, EKLENEN).carried], ['2025-12-08', 1]);
  const gecmise = yap(eski.state, { type: 'task.edit', id: eski.id, due: '2025-12-05' }, baglam(EKLENEN)).state.tasks[eski.id]!;
  assert.equal(gecmise.week, '2025-12-08');
});

test('K56 teslimi olan iş, tarihini Asistan’ın koyduğundan önce gelir', () => {
  const g = eklenen(EKLENEN, {}), s = sirala(g.state, { type: 'task.add', title: 'Pazartesi biter', projectId: null, week: EKLENEN, due: '2025-12-22' });
  const sira = planView(s, EKLENEN, EKLENEN).pool.map((t) => (t.id === g.id ? 'Asistan’ınki' : t.due ? 'teslim' : 'esnek'));
  assert.ok(sira.lastIndexOf('teslim') < sira.indexOf('Asistan’ınki'), sira.join());
});
