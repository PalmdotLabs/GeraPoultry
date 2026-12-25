import assert from 'node:assert/strict';
import test from 'node:test';
import { employeeHome } from '../src/farm/employee-home';

function tasks(...permissions: Parameters<typeof employeeHome>[0]) {
  return employeeHome(permissions).workGroups.flatMap((group) =>
    group.actions
      .filter((action) => action.enabled)
      .map((action) => action.task),
  );
}

test('read-only accounts start on Overview, unassigned accounts have an empty Work view', () => {
  const reader = employeeHome(['eggs.collection.read']);
  assert.deepEqual(reader.destinations, ['overview']);
  assert.equal(reader.canCollect, false);
  assert.equal(reader.canReadFlocks, false);
  assert.deepEqual(employeeHome([]).destinations, ['work']);
  assert.deepEqual(tasks(), []);
});

test('collectors and mill workers can enter data without gaining unrelated reads', () => {
  const collector = employeeHome(['eggs.collection.create', 'farm.setup.read']);
  assert.equal(collector.canCollect, true);
  assert.deepEqual(collector.destinations, ['work']);
  assert.deepEqual(tasks('eggs.collection.create'), []);
  assert.deepEqual(
    tasks('feed.production.create', 'feed.distribution.create'),
    ['feedProduction', 'feedTransfer', 'feedReturn'],
  );
  assert.deepEqual(tasks('feed.production.create'), ['feedProduction']);
});

test('shed vaccination and movement require setup while a scheduled dose uses its flock', () => {
  const health = employeeHome(['flocks.read', 'flocks.vaccination.create']);
  assert.equal(health.canRecordVaccinations, true);
  assert.equal(health.canRecordShedVaccination, false);
  assert.deepEqual(health.destinations, ['overview']);
  assert.deepEqual(tasks('flocks.read', 'flocks.movement.create'), []);
  const full = employeeHome([
    'farm.setup.read',
    'flocks.read',
    'flocks.vaccination.create',
    'flocks.movement.create',
  ]);
  assert.equal(full.canMoveBirds, true);
  assert.equal(full.canRecordShedVaccination, true);
  assert.deepEqual(full.destinations, ['work', 'overview']);
});

test('initial stage and chick purchasing are independent grants on an authorized arrival', () => {
  const arrival = ['flocks.create', 'farm.setup.read'];
  assert.equal(employeeHome(arrival).canSetInitialStage, false);
  assert.equal(employeeHome(arrival).canIncludeChicks, false);
  assert.equal(
    employeeHome([...arrival, 'flocks.stage.create']).canSetInitialStage,
    true,
  );
  assert.equal(
    employeeHome([...arrival, 'purchases.create']).canIncludeChicks,
    true,
  );
  assert.equal(
    employeeHome([...arrival, 'purchases.read']).canIncludeChicks,
    false,
  );
  assert.equal(
    employeeHome(['purchases.create', 'flocks.stage.create']).canIncludeChicks,
    false,
  );
});
