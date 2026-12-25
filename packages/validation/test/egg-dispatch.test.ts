import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchSplit, dispatchTotal } from '../src/quantities';

test('single material, mixed and loose dispatches partition exactly', () => {
  assert.deepEqual(dispatchSplit(301, 'mixed', '6'), {
    full: 10,
    loose: 1,
    plastic: 6,
    paper: 4,
  });
  assert.equal(dispatchSplit(301, 'mixed', '10').paper, undefined);
  assert.equal(dispatchSplit(301, 'mixed', '-1').plastic, undefined);
  assert.equal(dispatchSplit(60, 'paper', '').paper, 2);
  assert.equal(dispatchSplit(60, 'plastic', '').plastic, 2);
  assert.equal(dispatchTotal(2, 0, 0, { loose: '6.25' }), '12.50');
  assert.equal(dispatchTotal(30, 1, 0, { plastic: '5' }), '150.00');
  assert.equal(dispatchTotal(30, 0, 1, { paper: '5.5' }), '165.00');
  assert.equal(
    dispatchTotal(301, 10, 2, { plastic: '5', paper: '6', loose: '4' }),
    undefined,
  );
  assert.equal(
    dispatchTotal(30, 1, 0, { plastic: '5', loose: '6' }),
    undefined,
  );
  assert.equal(dispatchTotal(31, 1, 0, { plastic: '5' }), undefined);
});
test('dispatch totals round to paise only after summing all groups', () => {
  assert.equal(
    dispatchTotal(61, 1, 1, {
      plastic: '1.0001',
      paper: '1.0001',
      loose: '1.001',
    }),
    '61.01',
  );
});
