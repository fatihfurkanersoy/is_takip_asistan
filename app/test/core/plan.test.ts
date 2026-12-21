import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { State } from '../../src/core/model.ts';
import { answeredWaits, dueBetween, openWaits, planView, progress } from '../../src/core/plan.ts';
import { meetingsOn } from '../../src/core/calendar.ts';
import { demoState } from '../../src/core/demo.ts';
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
  const s = ornek(), sonraki = gun(8);
  const p = planView(s, sonraki, sonraki);
  assert.equal(p.open.length, 6);
  assert.equal(p.day.length, 0);
  assert.ok(p.pool.every((t) => t.carried === 1));
  assert.equal(planView(s, gun(16), gun(16)).pool[0]!.carried, 2);
  assert.equal(planView(s, PZT, sonraki).open.length, 0);
  assert.equal(bul(s, 'Dünkü testin raporunu yaz').week, PZT);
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

test('teslimler tarih sırasıyla ve yalnız açık işler için listelenir', () => {
  const s0 = ornek(), can = bul(s0, 'CAN hattını yükte test et');
  assert.deepEqual(adlar(dueBetween(s0, PZT, gun(6))), ['40 A koruma testini yap', 'CAN hattını yükte test et']);
  assert.deepEqual(adlar(dueBetween(s0, gun(4), gun(4))), ['CAN hattını yükte test et']);
  const s1 = sirala(s0, { type: 'task.done', id: can.id, done: true }, { type: 'project.archive', id: projeId(s0, 'Batarya'), archived: true });
  assert.deepEqual(dueBetween(s1, PZT, gun(6)), []);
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
