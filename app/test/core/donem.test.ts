import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, type Day } from '../../src/core/dates.ts';
import { monthsName, periodName, periodOf, shiftPeriod, type Span } from '../../src/core/work-period.ts';

const BUGUN = '2026-12-23';
const aralik = (span: Span, at: Day, more?: number, today: Day = BUGUN) => Object.values(periodOf(span, at, today, more)).join(' ');

test('günlük son on günle açılır, hafta ve ay bugünü geçmez', () => {
  assert.equal(aralik('days', BUGUN), '2026-12-14 2026-12-23');
  assert.equal(aralik('week', BUGUN), '2026-12-21 2026-12-23');
  assert.equal(aralik('month', BUGUN), '2026-12-01 2026-12-23');
  assert.equal(aralik('week', '2026-12-16'), '2026-12-14 2026-12-20');
  assert.equal(aralik('month', '2028-02-10', 0, '2028-05-01'), '2028-02-01 2028-02-29');
  assert.equal(aralik('days', '2027-01-15'), '2026-12-14 2026-12-23', 'gelecek gün seçilemez');
});

test('istatistikler yılın bugüne kadarını, geçmiş yılın tamamını gösterir', () => {
  assert.equal(aralik('year', BUGUN), '2026-01-01 2026-12-23');
  assert.equal(aralik('year', '2024-02-29'), '2024-01-01 2024-12-31');
  assert.equal(shiftPeriod('year', BUGUN, BUGUN, -1), '2025-12-31');
  assert.equal(shiftPeriod('year', '2024-05-05', BUGUN, 1), '2025-12-31');
  assert.equal(shiftPeriod('year', '2025-05-05', BUGUN, 1), null, 'içinde bulunulan yıl bugünü izler');
});

test('önceki günler ay ve yıl sınırından geçerek eklenir', () => {
  assert.equal(aralik('days', '2027-01-05', 1, '2027-01-05'), '2026-12-17 2027-01-05');
  assert.equal(aralik('week', '2027-01-05', 1, '2027-01-05'), '2026-12-28 2027-01-05');
  assert.equal(aralik('month', '2027-01-05', 2, '2027-01-05'), '2026-11-01 2027-01-05');
});

test('oklar boşluk ve tekrar bırakmadan ilerler, bugüne varınca seçim bugünü izler', () => {
  for (const span of ['days', 'week', 'month', 'year'] as const) {
    let at: Day | null = BUGUN;
    const once = periodOf(span, at, BUGUN);
    for (let i = 0, onceki = once; i < 15; i++) {
      at = shiftPeriod(span, at, BUGUN, -1)!;
      const p = periodOf(span, at, BUGUN);
      assert.equal(p.to, addDays(onceki.from, -1), `${span} ${i}`);
      assert.ok(diffDays(p.from, p.to) >= 6);
      onceki = p;
    }
    for (let i = 0; i < 15; i++) at = shiftPeriod(span, at ?? BUGUN, BUGUN, 1);
    assert.equal(at, null, span);
    assert.deepEqual(periodOf(span, BUGUN, BUGUN), once);
    assert.equal(shiftPeriod(span, BUGUN, BUGUN, 1), null);
  }
});

test('dönemin adı yalnız gereken kadarını yazar', () => {
  assert.equal(periodName({ from: '2026-12-14', to: BUGUN }), '14 – 23 Aralık 2026');
  assert.equal(periodName({ from: '2026-11-24', to: '2026-12-03' }), '24 Kasım – 3 Aralık 2026');
  assert.equal(periodName({ from: '2025-12-28', to: '2026-01-03' }), '28 Aralık 2025 – 3 Ocak 2026');
  assert.equal(periodName({ from: BUGUN, to: BUGUN }), '23 Aralık 2026');
  assert.equal(monthsName({ from: '2026-12-14', to: BUGUN }), 'Aralık 2026');
  assert.equal(monthsName({ from: '2026-11-24', to: '2026-12-03' }), 'Kasım – Aralık 2026');
  assert.equal(monthsName({ from: '2025-12-28', to: '2026-01-03' }), 'Aralık 2025 – Ocak 2026');
});
