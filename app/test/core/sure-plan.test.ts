// GitLab’a yazılacakların planı, onay metni ve hangi dönemin ne zaman kontrol edildiği.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkedAt, cover, lastCheck, pieces, staleIn } from '../../src/core/time-cover.ts';
import { clearPlan, fixPlan, planSign, planText, sendPlan, type TimePlan } from '../../src/core/time-plan.ts';
import type { State } from '../../src/core/model.ts';
import { bag, bul, esitle, gunluk, sure, yaz } from './sure-ornek.ts';

const G = '2026-12-24';
const duz = ({ remove, add }: TimePlan) => [remove.map((t) => t.no), add.map((a) => [a.summary, a.link.iid, a.day, a.minutes])];
const degis = (s: State, ad: string, ek: object) => yaz(s, { type: 'work.edit', id: bul(s, ad).id, ...ek });

test('yeni satır yalnız kendi süresini, çalışıldığı güne ve kendi adıyla gönderir', () => {
  const s = gunluk([G, 'Kayıtları inceleme', 120, 31], [G, 'Süresiz', null, 31], [G, 'Bağsız', 30]);
  assert.deepEqual(['Kayıtları inceleme', 'Süresiz', 'Bağsız'].map((ad) => duz(sendPlan(bul(s, ad)))), [[[], [['Kayıtları inceleme', 31, G, 120]]], [[], []], [[], []]]);
});
test('artışta ilk kayıt durur, yalnız fark eklenir; azalışta eklenen kayıt silinir, yoksa silinip yeniden yazılır', () => {
  const bir = esitle(gunluk([G, 'Test', 60, 31]), [sure(1, 31, G, 60)]).state, artan = degis(bir, 'Test', { minutes: 90 });
  assert.deepEqual([duz(fixPlan(artan, bul(artan, 'Test'))), planText(fixPlan(artan, bul(artan, 'Test')))], [[[], [['Test', 31, G, 30]]], 'GitLab’a 30 dk eklenecek.']);
  const azalan = degis(bir, 'Test', { minutes: 45 }), plan = fixPlan(azalan, bul(azalan, 'Test'));
  assert.deepEqual([duz(plan), planText(plan)], [[[1], [['Test', 31, G, 45]]], 'GitLab’daki 1 sa kaydı silinip yerine 45 dk yazılacak.']);
  const iki = esitle(gunluk([G, 'Test', 90, 31]), [sure(1, 31, G, 60), sure(2, 31, G, 30)]).state, geri = degis(iki, 'Test', { minutes: 60 }), kisa = degis(iki, 'Test', { minutes: 70 });
  assert.deepEqual([duz(fixPlan(geri, bul(geri, 'Test'))), planText(fixPlan(geri, bul(geri, 'Test')))], [[[2], []], 'GitLab’daki 30 dk kaydı silinecek.']);
  assert.deepEqual(duz(fixPlan(kisa, bul(kisa, 'Test'))), [[2], [['Test', 31, G, 10]]]);
  assert.notEqual(planSign(fixPlan(kisa, bul(kisa, 'Test'))), planSign(fixPlan(geri, bul(geri, 'Test'))));
});
test('ortak kayıttan bir satır ayrılınca öbürünün payı kendi adıyla yeniden yazılır', () => {
  const s = esitle(gunluk([G, 'Test', 30, 31], [G, 'Rapor', 45, 31]), [sure(1, 31, G, 75)]).state, plan = clearPlan(s, bul(s, 'Test'));
  assert.deepEqual([duz(plan), planText(plan)], [[[1], [['Rapor', 31, G, 45]]], 'GitLab’daki 1 sa 15 dk kaydı silinip yerine 45 dk yazılacak.']);
  const az = degis(s, 'Test', { minutes: 20 });
  assert.deepEqual(duz(fixPlan(az, bul(az, 'Test'))), [[1], [['Test', 31, G, 20], ['Rapor', 31, G, 45]]]);
});
test('taşınan satır eski yerinden silinip yenisine yazılır, bulunamayan yeniden yazılır, işareti kaldırılmış olan kendiliğinden düzeltilmez', () => {
  const bir = esitle(gunluk([G, 'Test', 60, 31]), [sure(1, 31, G, 60)]).state, tasinan = degis(bir, 'Test', { day: '2026-12-23', link: bag(32) }), plan = fixPlan(tasinan, bul(tasinan, 'Test'));
  assert.deepEqual([duz(plan), planText(plan)], [[[1], [['Test', 32, '2026-12-23', 60]]], 'GitLab’daki 1 sa kaydı silinip yerine 23 Ara gününe #32 için 1 sa yazılacak.']);
  const yok = esitle(bir, []).state;
  assert.deepEqual(duz(fixPlan(yok, bul(yok, 'Test'))), [[], [['Test', 31, G, 60]]]);
  const kalkan = yaz(bir, { type: 'work.mark', id: bul(bir, 'Test').id, done: false });
  assert.deepEqual([duz(fixPlan(kalkan, bul(kalkan, 'Test'))), duz(clearPlan(kalkan, bul(kalkan, 'Test')))], [[[], []], [[1], []]]);
});

test('kontrol edilen dönemler: yenisi eskisinin üstüne yazar, eksik ve eskimiş bölümler ayrı istenir', () => {
  const parcali = cover(cover([], '2026-12-01', '2026-12-25', 100), '2026-12-12', '2026-12-25', 900);
  assert.deepEqual([lastCheck(parcali, '2026-12-01', '2026-12-25'), checkedAt(parcali, '2026-12-01', '2026-12-25'), lastCheck(parcali, '2026-12-01', '2026-12-05'), lastCheck(parcali, '2026-11-01', '2026-11-30')], [900, 100, 100, null]);
  let c = cover([], '2026-12-01', '2026-12-31', 100);
  c = cover(c, '2026-12-10', '2026-12-12', 200);
  assert.deepEqual(c, [{ from: '2026-12-01', to: '2026-12-09', at: 100 }, { from: '2026-12-10', to: '2026-12-12', at: 200 }, { from: '2026-12-13', to: '2026-12-31', at: 100 }]);
  assert.deepEqual([checkedAt(c, '2026-12-05', '2026-12-11'), checkedAt(c, '2026-12-10', '2026-12-11'), checkedAt(c, '2026-11-30', '2026-12-11')], [100, 200, null]);
  assert.deepEqual(staleIn(c, '2026-11-28', '2026-12-20', 150, 31), [['2026-12-13', '2026-12-20'], ['2026-11-28', '2026-12-09']]);
  assert.deepEqual(staleIn(c, '2026-12-10', '2026-12-12', 150, 31), []);
  assert.deepEqual(cover(cover([], '2026-12-01', '2026-12-05', 5), '2026-12-06', '2026-12-09', 5), [{ from: '2026-12-01', to: '2026-12-09', at: 5 }]);
  assert.deepEqual(pieces('2026-12-01', '2026-12-20', 14), [['2026-12-07', '2026-12-20'], ['2026-12-01', '2026-12-06']]);
});
