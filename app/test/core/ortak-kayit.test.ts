// Aynı issue’ya girebilecek öbür günlük kayıtları.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../../src/core/assist-limits.ts';
import { matesOf } from '../../src/core/mates.ts';
import { emptyState, type State, type WorkEntry } from '../../src/core/model.ts';

type Acik = { [K in keyof State]: Record<string, State[K][string]> };
function kur(satirlar: [id: string, title: string, day: string, ek?: Partial<WorkEntry>][]) {
  const s = emptyState() as Acik;
  for (const [id, name] of [['x', 'XYZ'], ['k', 'KTR']]) s.projects[id!] = { id: id!, name: name!, color: '#ff7b61', icon: 'fan' as never, pos: 0, note: null, labels: [], repos: [], wiki: null, archivedAt: null, createdAt: 0 } as never;
  for (const [id, title, day, ek] of satirlar) s.workEntries[id] = { id, title, day, minutes: 60, projectId: null, projectName: null, taskId: null, meetingId: null, link: null, note: '', markedAt: null, markedMinutes: null, pos: 0, createdAt: 0, updatedAt: 0, ...ek } as WorkEntry;
  return s as State;
}
const link = { project: 'ekip/isler', iid: 3, url: 'https://git.test/3' };

test('yalnız GitLab’a girilmemiş, issue’su olmayan ve başka projeye yazılmamış kayıtlara bakılır', () => {
  const s = kur([
    ['a', 'XYZ ölçüm yazılımını geliştirdim', '2026-12-23', { projectId: 'x' }],
    ['b', 'XYZ ölçüm yazılımı ekranı', '2026-12-21'], ['c', 'XYZ ölçüm yazılımı bağlı', '2026-12-20', { link }], ['d', 'XYZ ölçüm yazılımı girilmiş', '2026-12-19', { markedAt: 5, markedMinutes: 60 }],
    ['e', 'XYZ ölçüm yazılımı başka projede', '2026-12-18', { projectId: 'k' }], ['f', 'KTR ölçüm yazılımı', '2026-12-17'], ['g', 'Diş hekimi', '2026-12-16'],
  ]);
  const m = matesOf(s, s.workEntries.a!);
  assert.deepEqual(m.map((x) => [x.id, x.close]), [['b', true], ['g', false]], 'başka ürünün kaydı hiç sorulmaz; ürünü yazmayan en sonda kalır, işaretlenmez');
  assert.deepEqual([m[0]!.day, m[0]!.project], ['2026-12-21', null]);
});

test('aynı adlı ve aynı görevin kaydı hep aynı iştir ve öne gelir; sayı sınırlıdır', () => {
  const s = kur([
    ['a', 'XYZ ölçüm yazılımını geliştirdim', '2026-12-23', { taskId: 't' }], ['b', 'xyz ölçüm yazılımını geliştirdim', '2026-12-10'], ['c', 'Ekranı düzelttim', '2026-12-22', { taskId: 't' }],
    ...Array.from({ length: 30 }, (_, i): [string, string, string] => [`n${i}`, `XYZ ölçüm yazılımı ${i}. adım`, '2026-12-01']),
  ]);
  const m = matesOf(s, s.workEntries.a!);
  assert.equal(m.length, LIMITS.mates);
  assert.deepEqual(m.slice(0, 2).map((x) => [x.id, x.same, x.close]).sort(), [['b', true, true], ['c', true, true]]);
});

test('yalnız ürünün adı ortaksa kayıt sorulur ama modelsiz işaretlenmez', () => {
  const s = kur([['a', 'XYZ ölçüm yazılımını geliştirdim', '2026-12-23'], ['b', 'XYZ haftalık toplantısı', '2026-12-22'], ['c', 'XYZ kablo demetini çizdim', '2026-12-21']]);
  assert.deepEqual(matesOf(s, s.workEntries.a!).filter((x) => x.close), []);
});
