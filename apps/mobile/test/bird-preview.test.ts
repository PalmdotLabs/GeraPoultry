import test from 'node:test';
import assert from 'node:assert/strict';
import { birdPreview } from '../src/farm/bird-preview';

test('loss, new placement and existing movement previews conserve birds', () => {
  assert.deepEqual(birdPreview('3', 100), {
    kind: 'preview',
    sourceAfter: 97,
    destinationAfter: undefined,
  });
  assert.deepEqual(birdPreview('12', 100, 0), {
    kind: 'preview',
    sourceAfter: 88,
    destinationAfter: 12,
  });
  assert.deepEqual(birdPreview('88', 88, 12), {
    kind: 'preview',
    sourceAfter: 0,
    destinationAfter: 100,
  });
  assert.deepEqual(birdPreview('89', 88, 12), {
    kind: 'shortage',
    available: 88,
  });
  for (const input of ['0', '', '1.5', '-1', '1e2', '0xa'])
    assert.equal(birdPreview(input, 10), null);
});
