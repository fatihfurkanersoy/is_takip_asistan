import assert from 'node:assert/strict';
import { test } from 'node:test';
import { share } from '../../src/core/calendar.ts';
import { shortTitle } from '../../src/core/my-issues.ts';

test('ayın hücresini toplantılar ve teslimler paylaşır, ikisi de varsa ikisine de yer kalır', () => {
  assert.deepEqual([share(3, 1, 2), share(1, 3, 2), share(4, 4, 2)], [[1, 1], [1, 1], [1, 1]]);
  assert.deepEqual([share(4, 0, 2), share(0, 4, 2)], [[2, 0], [0, 2]], 'tek tür varsa yerin tamamı onundur');
  assert.deepEqual([share(1, 3, 3), share(3, 1, 3), share(0, 0, 3)], [[1, 2], [2, 1], [0, 0]]);
});

test('hücrede baştaki kısa büyük harfli kod düşer, başka ad olduğu gibi kalır', () => {
  assert.equal(shortTitle('GENEL | ölçüm raporu'), 'Ölçüm raporu');
  assert.equal(shortTitle('Sensör Kartı: ölçüm raporu'), 'Sensör Kartı: ölçüm raporu');
  assert.equal(shortTitle('Ölçüm raporu'), 'Ölçüm raporu');
});
