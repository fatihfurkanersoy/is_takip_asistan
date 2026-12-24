import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyChanges, type Activity, type State } from '../../src/core/model.ts';
import { openWaits, planView } from '../../src/core/plan.ts';
import { search, type HitKind } from '../../src/core/search.ts';
import { projectStatus } from '../../src/core/status.ts';
import { an, baglam, bul, gun, ornek, projeId, PZT, sirala, yap } from './yardim.ts';

const durum = (s: State, ad: string, simdi = an(PZT, '12:00')) => projectStatus(s, projeId(s, ad), simdi);
const hareket = (s: State, a: Partial<Activity>) =>
  applyChanges(s, [{ t: 'activities', id: 'h1', b: null, a: { id: 'h1', projectId: null, kind: 'merge', text: '', url: null, at: 0, ...a } }]);

test('A02 kartta en yeni iz görünür: önce kullanıcının notu', () => {
  const s = ornek();
  assert.deepEqual([durum(s, 'Batarya').text, durum(s, 'Batarya').source], ['Akım sınırı 40 A olarak belirlendi.', 'note']);
});

test('adım işaretlenince kart sonraki adımı kendisi yazar', () => {
  const s0 = ornek(), t = bul(s0, '40 A koruma testini yap');
  const s = sirala(s0, { type: 'step.done', id: t.id, step: t.steps[1]!.items[0]!.id, done: true });
  const d = durum(s, 'Batarya');
  assert.equal(d.text, 'Sonraki adım → 40 A sınırını doğrula');
  assert.deepEqual([d.source, d.progress], ['steps', '3/5']);
  assert.equal(s.projects[projeId(s, 'Batarya')]!.note!.text, 'Akım sınırı 40 A olarak belirlendi.');
});

test('son adım da bitince kart işin adımlarının tamamlandığını söyler', () => {
  let s = ornek();
  const t = bul(s, 'Telemetri dalını birleştir');
  s = sirala(s, ...t.steps[0]!.items.map((x) => ({ type: 'step.done' as const, id: t.id, step: x.id, done: true })));
  assert.equal(durum(s, 'Telemetri').text, 'Adımlar bitti → Telemetri dalını birleştir');
});

test('görev notu ve biten iş karta yansır', () => {
  const s0 = ornek(), t = bul(s0, 'Eda ile şemayı incele');
  const notlu = sirala(s0, { type: 'task.memo', id: t.id, text: 'Besleme katı kaldı.' });
  assert.deepEqual([durum(notlu, 'Sensör Kartı').text, durum(notlu, 'Sensör Kartı').source], ['Besleme katı kaldı.', 'memo']);
  const biten = yap(notlu, { type: 'task.done', id: t.id, done: true }, baglam(PZT, '11:00')).state;
  assert.deepEqual([durum(biten, 'Sensör Kartı').text, durum(biten, 'Sensör Kartı').source], ['Bitti → Eda ile şemayı incele', 'done']);
});

test('GitLab ve yapay zekâ kullanıcının cümlesinin yerine geçmez, yanında durur', () => {
  const s0 = ornek(), id = projeId(s0, 'Telemetri');
  const s = hareket(s0, { projectId: id, text: '“telemetri” birleştirildi.', at: an(PZT, '11:00') });
  const d = durum(s, 'Telemetri');
  assert.equal(d.text, 'Anten için fiyat teklifi istendi.');
  assert.equal(d.aside!.text, '“telemetri” birleştirildi.');
  assert.equal(durum(hareket(s0, { projectId: id, text: 'eski', at: an(gun(-9)) }), 'Telemetri').aside, null);
});

test('hiç iz yoksa hareket ana cümle olur, o da yoksa uydurma özet yazılmaz', () => {
  const { state: s0, created } = yap(ornek(), { type: 'project.add', name: 'Ev', color: '#ff9984', icon: 'home' });
  assert.deepEqual([projectStatus(s0, created!, an(PZT)).text, projectStatus(s0, created!, an(PZT)).source], ['', 'none']);
  const s = hareket(s0, { projectId: created!, text: 'ana: ilk gönderim', kind: 'push', at: an(PZT) });
  assert.deepEqual([projectStatus(s, created!, an(PZT)).text, projectStatus(s, created!, an(PZT)).source], ['ana: ilk gönderim', 'push']);
});

test('uzun süre dokunulmayan proje işaretlenir', () => {
  const s = ornek();
  assert.equal(durum(s, 'Sensör Kartı').stale, true);
  assert.equal(durum(s, 'Telemetri').stale, false);
});

test('rafa kalkan projenin işi, bekleyeni ve kartı ortadan çekilir, geri gelir', () => {
  const s0 = ornek(), id = projeId(s0, 'Telemetri');
  const s = sirala(s0, { type: 'project.archive', id, archived: true });
  assert.equal(planView(s, PZT, PZT).open.length, 4);
  assert.equal(openWaits(s).length, 1);
  assert.equal(planView(sirala(s, { type: 'project.archive', id, archived: false }), PZT, PZT).open.length, 6);
});

const ara = (q: string) => search(ornek(), q, PZT).map((r) => [r.kind, r.title]);

test('arama proje, görev, adım, toplantı, bekleyen ve mesajı bulur', () => {
  assert.deepEqual(ara('sensör')[0], ['project', 'Sensör Kartı']);
  assert.deepEqual(ara('sema')[0], ['task', 'Eda ile şemayı incele']);
  assert.ok(ara('sıcaklık eğrisi').some(([k, t]) => k === 'task' && t === '40 A koruma testini yap'));
  assert.ok(ara('surum plani').some(([k]) => k === 'meeting'));
  assert.ok(ara('fiyat teklifi').some(([k]) => k === 'wait'));
  assert.ok(ara('iki hücre').some(([k]) => k === 'message'));
  assert.deepEqual(ara('zzz'), []);
});

test('birden çok kelime her sırada aranır, başlangıçta eşleşen öne geçer', () => {
  assert.equal(ara('test can')[0]![1], 'CAN hattını yükte test et');
  assert.match(ara('anten')[0]![1]!, /^Anten/);
});

test('kapatılan bölümün kayıtları aramada çıkmaz, yerini öteki sonuçlar alır', () => {
  const turler = (hide: HitKind[]) => new Set(search(ornek(), 'e', PZT, { limit: 100, hide }).map((r) => r.kind));
  assert.ok(turler([]).has('wait') && turler([]).has('message'));
  assert.ok(!turler(['wait', 'message']).has('wait') && !turler(['wait', 'message']).has('message'));
  assert.equal(search(ornek(), 'e', PZT, { limit: 5, hide: ['wait'] }).length, 5);
});

test('boş aramada projeler listelenir', () => {
  assert.deepEqual(ara('').map(([, t]) => t), ['Motor ECU', 'Batarya', 'Telemetri', 'Sensör Kartı']);
});

test('ilk günü silinen serinin araması kalan ilk günü açar', () => {
  const { state, created } = yap(ornek(), { type: 'meeting.add', title: 'Kalibrasyon turu', projectId: null, day: gun(1), start: 600, duration: 30, repeat: 'weekly' });
  const bulunan = (s: State) => search(s, 'kalibrasyon turu', PZT).map((r) => r.day);
  assert.deepEqual(bulunan(state), [gun(1)]);
  assert.deepEqual(bulunan(sirala(state, { type: 'meeting.remove', id: created!, from: gun(1), only: true })), [gun(8)]);
});

test('aramada saklanan mesajlar kayıtlardan sonra gelir', () => {
  const turler = ara('test').map(([tur]) => tur);
  assert.ok(turler.indexOf('message') > turler.lastIndexOf('task'), turler.join());
});

test('toplantı konumuyla da bulunur', () => {
  const s0 = ornek(), m = Object.values(s0.meetings).find((x) => x.title === 'Anten seçimi')!;
  const s = sirala(s0, { type: 'meeting.edit', id: m.id, place: 'Kırmızı oda' });
  assert.deepEqual(search(s, 'kirmizi oda', PZT).map((r) => r.title), ['Anten seçimi']);
});
