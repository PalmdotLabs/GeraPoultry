import assert from 'node:assert/strict';
import test from 'node:test';
import {
  completesBackDrag,
  homeBackTarget,
  inlineActions,
  isBackDrag,
} from '../src/farm/navigation';

test('Back closes the account before history, then returns to Work only when available', () => {
  assert.equal(homeBackTarget(true, true, true), 'account');
  assert.equal(homeBackTarget(false, true, true), 'history');
  assert.equal(homeBackTarget(false, false, true), 'work');
  assert.equal(homeBackTarget(false, false, false), null);
});
test('only single-touch rightward drags from the leading edge begin Back', () => {
  const edge = { x0: 10, dx: 28, dy: 5, numberActiveTouches: 1 };
  assert.ok(isBackDrag(edge));
  for (const patch of [
    { x0: 28 },
    { dx: -40 },
    { dy: 16 },
    { dx: 6 },
    { numberActiveTouches: 2 },
  ]) {
    assert.equal(isBackDrag({ ...edge, ...patch }), false);
  }
});
test('Back needs a deliberate release and ignores short or vertical movement', () => {
  assert.equal(completesBackDrag(80, 12, 320), true);
  assert.equal(completesBackDrag(80, 12, 390), false);
  assert.equal(completesBackDrag(155, 13, 1024), true);
  assert.equal(completesBackDrag(180, 180, 390), false);
  assert.equal(completesBackDrag(3, 2, 320), false);
});
test('keep save actions scrollable with large type, short screens and keyboard', () => {
  assert.equal(inlineActions(860, 1, false), false);
  assert.equal(inlineActions(860, 1, true), true);
  assert.equal(inlineActions(860, 1.5, false), true);
  assert.equal(inlineActions(390, 1, false), true);
});
