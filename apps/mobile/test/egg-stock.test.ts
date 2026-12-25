import assert from 'node:assert/strict';
import test from 'node:test';
import type { EggInventory } from '@poultry/validation';
import {
  sourceBalance,
  storageRequest,
  storageLocations,
  stockLabel,
  type MovementDraft,
} from '../src/farm/egg-stock';
import { employeeHome } from '../src/farm/employee-home';
import {
  henDayQuery,
  prepareChicks,
  prepareStage,
} from '../src/farm/flock-records';
const gradeId = '14522743-6135-4485-b22b-48646bfb07dc',
  locationId = 'd0810811-b5c4-4acf-913b-a77272666569',
  other = '2dbc7cd5-6451-43bb-8eb6-dd6f199b2fe1',
  id = '3c057d4e-afeb-49a8-b0ed-72b967c4fe2a';
const draft: MovementDraft = {
  gradeId,
  locationId,
  movedOn: '2026-12-17',
  direction: 'recover',
  dirtyOnly: false,
  quantity: '10',
};
const row = {
  locationId,
  gradeId,
  good: '6',
  dirty: '3',
  purchased: '4',
  physical: '13',
  counted: '10',
  sellable: '0',
};
const data: EggInventory = {
  grades: [{ id: gradeId, name: 'Large' }],
  locations: [
    { id: locationId, name: 'North', active: false },
    { id: other, name: 'South', active: true },
  ],
  includeDirty: false,
  stock: {
    totals: { farm: '103', cold: '13', sellable: '100' },
    balances: [
      row,
      {
        ...row,
        locationId: null,
        good: '96',
        physical: '103',
        counted: '100',
        sellable: '100',
      },
    ],
    recent: [],
  },
};
test('movement access and stock reads are independent from collections and setup', () => {
  const mover = employeeHome(['eggs.stock.move']);
  assert.equal(mover.canMoveStock, true);
  assert.equal(mover.canReadStock, false);
  assert.deepEqual(mover.destinations, ['work']);
  const reader = employeeHome(['eggs.stock.read']);
  assert.deepEqual(reader.destinations, ['overview']);
  assert.equal(reader.canMoveStock, false);
  assert.equal(employeeHome(['eggs.collection.read']).canReadStock, false);
  assert.equal(sourceBalance({ ...data, stock: null }, draft), null);
  assert.equal(
    typeof storageRequest(
      { ...data, stock: null },
      { ...draft, quantity: '99' },
      id,
    ),
    'object',
  );
});
test('recovery isolates facilities and categories, supports retired facilities, and cannot overdraw', () => {
  assert.equal(sourceBalance(data, draft), '10');
  assert.equal(sourceBalance(data, { ...draft, dirtyOnly: true }), '3');
  assert.equal(sourceBalance(data, { ...draft, locationId: other }), '0');
  assert.equal(
    sourceBalance(data, { ...draft, direction: 'store', locationId: other }),
    '100',
  );
  assert.deepEqual(
    storageLocations(data, 'store').map((l) => l.id),
    [other],
  );
  assert.equal(
    typeof storageRequest(data, { ...draft, direction: 'store' }, id),
    'string',
  );
  for (const quantity of ['11', '1.2', '1e1', '-2', '0', '', '2147483648'])
    assert.equal(
      typeof storageRequest(data, { ...draft, quantity }, id),
      'string',
    );
  assert.equal(
    typeof storageRequest(data, { ...draft, dirtyOnly: true }, id),
    'string',
  );
  assert.equal(
    typeof storageRequest(
      { ...data, includeDirty: true },
      { ...draft, dirtyOnly: true, quantity: '2' },
      id,
    ),
    'string',
  );
  assert.deepEqual(storageRequest(data, draft, id), {
    action: 'storage',
    gradeId,
    locationId,
    direction: 'recover',
    movedOn: draft.movedOn,
    dirtyOnly: false,
    eggCount: 10,
    submissionId: id,
  });
  assert.equal(stockLabel('9007199254740993'), '9,00,71,99,25,47,40,993');
});
test('flock records require both read grants for hen-day and separate access for each write', () => {
  const read = employeeHome(['flocks.read']);
  assert.equal(read.canReadHenDay, false);
  assert.equal(read.canChangeStage, false);
  assert.equal(read.canLinkChicks, false);
  const both = employeeHome([
    'flocks.read',
    'eggs.collection.read',
    'purchases.create',
    'flocks.stage.create',
  ]);
  assert.equal(both.canReadHenDay, true);
  assert.equal(both.canLinkChicks, true);
  assert.equal(both.canChangeStage, true);
  assert.equal(henDayQuery(id, draft.movedOn, '')?.liveLayingHens, undefined);
  assert.equal(henDayQuery(id, draft.movedOn, '0')?.liveLayingHens, 0);
  assert.equal(henDayQuery(id, draft.movedOn, '1.5'), null);
  assert.equal(henDayQuery(id, '2026-02-30', '10'), null);
});
test('post-arrival stage and purchase retain the original flock and exact values without adding placements', () => {
  assert.equal(typeof prepareStage(gradeId, '   ', id), 'string');
  assert.deepEqual(prepareStage(gradeId, ' Growers ', id), {
    action: 'stage',
    flockId: gradeId,
    stage: 'Growers',
    submissionId: id,
  });
  assert.equal(
    typeof prepareChicks(gradeId, other, draft.movedOn, '-3', id),
    'string',
  );
  assert.deepEqual(
    prepareChicks(gradeId, other, draft.movedOn, '123.4500', id),
    {
      action: 'chickPurchase',
      flockId: gradeId,
      supplierId: other,
      purchasedOn: draft.movedOn,
      purchaseCost: '123.4500',
      submissionId: id,
    },
  );
});
