import assert from 'node:assert/strict';
import test from 'node:test';
import { stockCounts, eggCount, calculate, trays, addDays } from './operations';

test('physical stock includes dirty eggs without making them sellable', () => {
  assert.deepEqual(
    stockCounts({
      farm_good_count: '45',
      farm_dirty_count: '48',
      purchased_count: '25',
    }),
    { physical: 118n, dirty: 48n, sellable: 70n },
  );
});
test('tray conversion rejects fractions, excess loose eggs and unsafe totals', () => {
  assert.equal(eggCount('1', '2'), 32);
  assert.equal(eggCount('', '1'), 1);
  assert.equal(eggCount('1.5', '2'), undefined);
  assert.equal(eggCount('1', '30'), undefined);
  assert.equal(eggCount('71582788', '8'), undefined);
  assert.equal(trays(32), '1 tray + 2 loose');
  assert.equal(trays(480), '16 trays + 0 loose');
});
test('exact paise, unit rates and balance deltas', () => {
  assert.equal(calculate('32', '5.25', 'price'), '168.00');
  assert.equal(calculate('1.005', '1', 'price'), '1.01');
  assert.equal(calculate('100', '3', 'rate'), '33.33');
  assert.equal(calculate('100', '0', 'rate'), undefined);
  assert.equal(
    calculate('9007199254740993.01', '0.02', 'add'),
    '9007199254740993.03',
  );
  assert.equal(calculate('20', '20.025', 'subtract'), '-0.025');
  assert.equal(calculate('1', '2e15', 'price'), undefined);
});
test('terms roll over calendar dates without timezone drift', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-12-26', 7), '2027-01-02');
  assert.equal(addDays('2026-02-29', 5), '');
  assert.equal(addDays('2026-01-01', -1), '');
});
