import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refusal, type Command } from '../../src/core/commands.ts';
import { applyChanges, revert, type State } from '../../src/core/model.ts';
import { planView } from '../../src/core/plan.ts';
import { an, bul, gun, ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const gunun = (s: State) => planView(s, PZT, PZT).day.map((t) => t.title);

test('boş başlık reddedilir ve hiçbir şey değişmez', () => {
  assert.throws(() => yap(ornek(), { type: 'task.add', title: '   ', projectId: null }), Refusal);
});

test('olmayan kayda verilen komut reddedilir', () => {
  assert.throws(() => yap(ornek(), { type: 'task.done', id: 'yok', done: true }), Refusal);
  assert.throws(() => yap(ornek(), { type: 'task.add', title: 'x', projectId: 'yok' }), Refusal);
});

test('sürükleme sıralar: önüne bırak, sona bırak', () => {
  const s0 = ornek(), [a, b, c] = planView(s0, PZT, PZT).day;
  let s = sirala(s0, { type: 'task.plan', id: c!.id, day: PZT, before: a!.id });
  assert.deepEqual(gunun(s), [c!.title, a!.title, b!.title]);
  s = sirala(s, { type: 'task.plan', id: a!.id, day: PZT, before: null });
  assert.deepEqual(gunun(s), [c!.title, b!.title, a!.title]);
});

test('aynı araya yüzlerce kez bırakmak sırayı bozmaz', () => {
  let s = ornek();
  const [a, b, c] = planView(s, PZT, PZT).day.map((t) => t.id) as [string, string, string];
  for (let i = 0; i < 200; i++) {
    s = sirala(s, { type: 'task.plan', id: i % 2 ? b : c, day: PZT, before: i % 2 ? c : b });
  }
  assert.deepEqual(planView(s, PZT, PZT).day.map((t) => t.id), [a, b, c]);
});

test('işi bitirmek odağı kapatır, açık adımları olduğu gibi bırakır', () => {
  const s0 = ornek(), id = bul(s0, '40 A koruma testini yap').id;
  const s1 = sirala(s0, { type: 'focus.set', id });
  const { state, notice } = yap(s1, { type: 'task.done', id, done: true });
  assert.equal(state.app.app!.focus, null);
  assert.equal(notice, 'Görev tamamlandı, 3 adım açık kaldı.');
  assert.deepEqual(state.tasks[id]!.steps, s0.tasks[id]!.steps);
  assert.equal(yap(state, { type: 'task.done', id, done: false }).state.tasks[id]!.doneAt, null);
});

test('başka hafta ya da güne taşınan iş odakta kalır', () => {
  const s0 = ornek(), id = bul(s0, '40 A koruma testini yap').id;
  const s = sirala(s0, { type: 'focus.set', id }, { type: 'task.plan', id, week: gun(7) });
  assert.equal(s.app.app!.focus, id);
});

test('odak yalnız açık bir işe konur ve geri al adımı sayılmaz', () => {
  const s0 = ornek(), id = bul(s0, 'Eda ile şemayı incele').id;
  assert.equal(yap(s0, { type: 'focus.set', id }).undoable, false);
  const bitti = sirala(s0, { type: 'task.done', id, done: true });
  assert.throws(() => yap(bitti, { type: 'focus.set', id }), Refusal);
});

test('yapıştırılan satırlar ayrı adımlara dönüşür, başlıksız işte Adımlar açılır', () => {
  const s0 = ornek(), id = bul(s0, 'Eda ile şemayı incele').id;
  const s = sirala(s0, { type: 'step.add', id, group: null, titles: ['Besleme', '  ', 'Topraklama '] });
  assert.equal(s.tasks[id]!.steps[0]!.title, 'Adımlar');
  assert.deepEqual(s.tasks[id]!.steps[0]!.items.map((x) => x.title), ['Besleme', 'Topraklama']);
});

test('adım düzenlenir ve silinir, boşalan başlık durur', () => {
  let s = ornek();
  const t = bul(s, 'Telemetri dalını birleştir'), g = t.steps[0]!;
  s = sirala(s, { type: 'step.edit', id: t.id, step: g.items[0]!.id, title: 'Farkları oku' });
  assert.equal(s.tasks[t.id]!.steps[0]!.items[0]!.title, 'Farkları oku');
  s = sirala(s, ...g.items.map((x): Command => ({ type: 'step.remove', id: t.id, step: x.id })));
  assert.deepEqual(s.tasks[t.id]!.steps[0]!.items, []);
  s = sirala(s, { type: 'group.remove', id: t.id, group: g.id });
  assert.equal(s.tasks[t.id]!.steps.length, 0);
});

test('projeyi silmek ona bağlı her şeyi kaldırır, geri almak hepsini getirir', () => {
  const s0 = ornek(), id = projeId(s0, 'Batarya');
  const s1 = sirala(s0, { type: 'focus.set', id: bul(s0, '40 A koruma testini yap').id }, { type: 'note.add', projectId: id, day: PZT, text: 'Hücre notu' });
  const { state, changes } = yap(s1, { type: 'project.remove', id });
  assert.equal(state.app.app!.focus, null);
  for (const t of ['tasks', 'sections', 'waits', 'meetings', 'messages', 'notes'] as const) {
    assert.ok(Object.values(state[t]).every((r) => r.projectId !== id), t);
  }
  assert.deepEqual(applyChanges(state, revert(state, changes)), s1);
});

test('başlık silinince görevler projede kalır', () => {
  const s0 = ornek(), bolum = Object.values(s0.sections).find((b) => b.title === 'CAN haberleşmesi')!;
  const icindekiler = Object.values(s0.tasks).filter((t) => t.sectionId === bolum.id);
  assert.ok(icindekiler.length > 0);
  const s = sirala(s0, { type: 'section.remove', id: bolum.id });
  assert.ok(icindekiler.every((t) => s.tasks[t.id]!.sectionId === null && s.tasks[t.id]!.projectId === bolum.projectId));
});

test('iş başka projeye geçince eski projenin başlığında kalmaz', () => {
  const s0 = ornek(), is = bul(s0, 'CAN hattını yükte test et');
  const s = sirala(s0, { type: 'task.edit', id: is.id, projectId: projeId(s0, 'Batarya') });
  assert.equal(s.tasks[is.id]!.sectionId, null);
});

test('görev bir başlığa alınır, sırası verilir, başlıktan çıkarılır', () => {
  const s0 = ornek(), is = bul(s0, 'CAN hattını yükte test et'), motor = projeId(s0, 'Motor ECU');
  const [can, test] = Object.values(s0.sections).filter((b) => b.projectId === motor).sort((a, b) => a.pos - b.pos);
  const ilk = Object.values(s0.tasks).filter((t) => t.sectionId === test!.id)[0]!;
  const { state, notice } = yap(s0, { type: 'task.move', id: is.id, sectionId: test!.id, before: ilk.id });
  assert.equal(notice, `“${test!.title}” başlığına alındı`);
  assert.equal(state.tasks[is.id]!.sectionId, test!.id);
  assert.ok(state.tasks[is.id]!.pos < state.tasks[ilk.id]!.pos);
  assert.deepEqual([state.tasks[is.id]!.week, state.tasks[is.id]!.day], [is.week, is.day], 'planı değişmez');
  const cikan = yap(state, { type: 'task.move', id: is.id, sectionId: null });
  assert.deepEqual([cikan.state.tasks[is.id]!.sectionId, cikan.state.tasks[is.id]!.projectId, cikan.notice], [null, motor, 'Başlıktan çıkarıldı']);
  assert.equal(yap(s0, { type: 'task.move', id: is.id, sectionId: can!.id, before: null }).notice, null, 'aynı başlıkta yalnız sıra değişir');
});

test('projesiz görev başlığa alınınca o projeye geçer, biten görev de başlık değiştirir', () => {
  const s0 = ornek(), bolum = Object.values(s0.sections).find((b) => b.title === 'CAN haberleşmesi')!;
  const { state, created } = yap(s0, { type: 'task.add', title: 'Projesiz iş', projectId: null });
  const s = sirala(state, { type: 'task.done', id: created!, done: true }, { type: 'task.move', id: created!, sectionId: bolum.id });
  assert.deepEqual([s.tasks[created!]!.projectId, s.tasks[created!]!.sectionId], [bolum.projectId, bolum.id]);
});

test('görev yeni bir başlıkla birlikte eklenir, aynı adda başlık varsa o kullanılır', () => {
  const s0 = ornek(), motor = projeId(s0, 'Motor ECU'), sayi = Object.keys(s0.sections).length;
  const yeni = yap(s0, { type: 'task.add', title: 'Fan eğrisi', projectId: motor, newSection: ' Soğutma ' });
  const bolum = yeni.state.sections[yeni.state.tasks[yeni.created!]!.sectionId!]!;
  assert.deepEqual([bolum.title, bolum.projectId], ['Soğutma', motor]);
  assert.deepEqual(applyChanges(yeni.state, revert(yeni.state, yeni.changes)), s0, 'tek adımda geri alınır');
  const is = bul(s0, 'CAN hattını yükte test et');
  const eski = sirala(yeni.state, { type: 'task.edit', id: is.id, newSection: 'soğutma' });
  assert.deepEqual([eski.tasks[is.id]!.sectionId, Object.keys(eski.sections).length], [bolum.id, sayi + 1]);
  assert.equal(yap(s0, { type: 'task.add', title: 'Projesiz', projectId: null, newSection: 'Soğutma' }).changes.length, 1, 'projesiz görevin başlığı olmaz');
});

test('planda bir başlığın içine bırakılan görev hem güne hem başlığa geçer', () => {
  const s0 = ornek(), bolum = Object.values(s0.sections).find((b) => b.title === 'CAN haberleşmesi')!, hedef = bul(s0, 'Dünkü testin raporunu yaz');
  const { state, created } = yap(s0, { type: 'task.add', title: 'Yeni iş', projectId: bolum.projectId });
  const s = sirala(state, { type: 'task.plan', id: created!, day: PZT, before: hedef.id, sectionId: bolum.id }), t = s.tasks[created!]!;
  assert.deepEqual([t.day, t.sectionId], [PZT, bolum.id]);
  assert.ok(t.pos < s.tasks[hedef.id]!.pos);
});

test('bekleyeni kapatmak başka hiçbir kaydı değiştirmez', () => {
  const s0 = ornek(), w = Object.values(s0.waits)[0]!;
  const { state, changes, notice } = yap(s0, { type: 'wait.done', id: w.id, done: true });
  assert.equal(notice, 'Yanıt alındı');
  assert.deepEqual(changes.map((c) => [c.t, c.id]), [['waits', w.id]]);
  assert.equal(state.waits[w.id]!.doneAt, an(PZT));
});

test('aynı adda ikinci proje açılmaz', () => {
  assert.throws(() => yap(ornek(), { type: 'project.add', name: 'motor ecu', color: '#6de9c0', icon: 'chip' }), Refusal);
});

test('geri alma, sonradan başka yerden değişen alanı ezmez', () => {
  const s0 = ornek(), is = bul(s0, 'Eda ile şemayı incele');
  const ilk = yap(s0, { type: 'task.edit', id: is.id, title: 'Yeni ad' });
  const link = { project: 'ekip/k', iid: 5, url: 'https://gitlab.test/5', state: 'closed' as const, due: null, spent: 0, estimate: 0 };
  const disari = applyChanges(ilk.state, [{ t: 'tasks', id: is.id, b: { link: is.link }, a: { link } }]);
  const geri = applyChanges(disari, revert(disari, ilk.changes));
  assert.equal(geri.tasks[is.id]!.title, 'Eda ile şemayı incele');
  assert.deepEqual(geri.tasks[is.id]!.link, link);
});

test('her komutun tersi, durumu birebir geri getirir', () => {
  const s0 = ornek();
  const t = bul(s0, '40 A koruma testini yap'), motor = projeId(s0, 'Motor ECU');
  const bolum = Object.values(s0.sections)[0]!, bekleyen = Object.values(s0.waits)[0]!, toplanti = Object.values(s0.meetings)[0]!;
  const komutlar: Command[] = [
    { type: 'project.add', name: 'Ev', color: '#ff9984', icon: 'home' },
    { type: 'project.edit', id: motor, name: 'Motor Kontrol', labels: ['motor'] },
    { type: 'project.note', id: motor, text: 'Yeni durum.' },
    { type: 'project.move', id: motor, before: null },
    { type: 'project.archive', id: motor, archived: true },
    { type: 'section.add', projectId: motor, title: 'Saha' },
    { type: 'section.rename', id: bolum.id, title: 'Yeni' },
    { type: 'section.move', id: bolum.id, before: null },
    { type: 'section.remove', id: bolum.id },
    { type: 'task.add', title: 'Yeni iş', projectId: motor, day: gun(1), due: gun(3) },
    { type: 'task.edit', id: t.id, title: 'Değişti', due: null },
    { type: 'task.plan', id: t.id, day: gun(4), before: null },
    { type: 'task.move', id: t.id, sectionId: null, before: null },
    { type: 'task.memo', id: t.id, text: 'Not' },
    { type: 'task.done', id: t.id, done: true },
    { type: 'task.remove', id: t.id },
    { type: 'day.clear', day: PZT },
    { type: 'wait.add', title: 'Yanıt', projectId: null },
    { type: 'wait.edit', id: bekleyen.id, title: 'Başka' },
    { type: 'wait.done', id: bekleyen.id, done: true },
    { type: 'wait.remove', id: bekleyen.id },
    { type: 'meeting.add', title: 'Haftalık', projectId: motor, day: gun(1), start: 600, duration: 30, repeat: 'weekly' },
    { type: 'meeting.edit', id: toplanti.id, day: gun(1), start: 615 },
    { type: 'meeting.attend', id: toplanti.id, day: toplanti.day, done: true },
    { type: 'meeting.remove', id: toplanti.id },
    { type: 'note.add', projectId: motor, day: PZT, text: 'Not' },
    { type: 'project.label', id: motor, label: 'PRJ-X' },
    { type: 'message.add', projectId: motor, text: 'Merhaba', author: 'Eda', day: PZT, ref: null },
  ];
  for (const k of komutlar) {
    const { state, changes } = yap(s0, k);
    assert.ok(changes.length > 0, k.type);
    assert.notDeepEqual(state, s0, k.type);
    assert.deepEqual(applyChanges(state, revert(state, changes)), s0, k.type);
  }
});

test('projeye wiki adresi yazılır, değişir ve kaldırılır', () => {
  const s0 = ornek(), id = projeId(s0, 'Motor ECU');
  const yaz = (wiki: string | null) => sirala(s0, { type: 'project.edit', id, wiki }).projects[id]!.wiki;
  assert.equal(yaz('git.test/ekip/ecu/-/wikis/home'), 'https://git.test/ekip/ecu/-/wikis/home');
  assert.equal(yaz('obsidian://open?vault=Wiki'), 'obsidian://open?vault=Wiki');
  assert.equal(yaz(null), null);
  assert.equal(yaz('   '), null);
  assert.throws(() => yaz('javascript:alert(1)'), /Wiki’nin adresini/);
});
