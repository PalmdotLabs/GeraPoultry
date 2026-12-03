import assert from 'node:assert/strict';
import test from 'node:test';
import { availableShedActions, shedOperationHref } from './shed-actions';

test('shed actions respect creation permissions and flock access', () => {
  const permissions = [
    'feed.distribution.create',
    'eggs.collection.create',
    'flocks.create',
    'flocks.movement.create',
    'flocks.vaccination.create',
  ];
  assert.deepEqual(availableShedActions(permissions), []);
  assert.deepEqual(
    availableShedActions([...permissions, 'farm.setup.read']).map(
      ({ id }) => id,
    ),
    ['feed', 'eggs', 'arrival'],
  );
  assert.deepEqual(
    availableShedActions([
      ...permissions,
      'farm.setup.read',
      'flocks.read',
    ]).map(({ id }) => id),
    ['transfer', 'feed', 'eggs', 'vaccination', 'arrival'],
  );
});

test('the operation link retains the source shed, selected flock and dates', () => {
  const url = new URL(
    shedOperationHref(
      { operation: 'transfer', shed: 'source', batch: 'batch' },
      { from: '2026-11-27', to: '2026-12-03' },
    ),
    'http://localhost',
  );
  assert.equal(url.pathname, '/sheds/operations');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    operation: 'transfer',
    shed: 'source',
    batch: 'batch',
    from: '2026-11-27',
    to: '2026-12-03',
  });
});
