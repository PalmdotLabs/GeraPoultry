import assert from 'node:assert/strict';
import test from 'node:test';
import {
  flockHref,
  resolveFlockView,
  toFlockOverview,
  type FlockOverviewRow,
} from './flock-overview';

function flock(
  placements: FlockOverviewRow['placements'],
  stages: FlockOverviewRow['stages'] = [],
): FlockOverviewRow {
  return {
    id: 'b2cd9b4b-6baf-4c2c-b3f3-c9b150c441f8',
    batchCode: 'BATCH-OPS',
    breedId: '3442c721-4f5c-4f5c-a457-f4ba45aaf17d',
    arrivalDate: '2026-12-01',
    ageAtArrival: 2,
    ageUnit: 'weeks',
    birdsHoused: 100,
    placements,
    stages,
  };
}

test('flock view URLs default to current, reset view changes, and preserve views while paging', () => {
  assert.equal(resolveFlockView(undefined), 'current');
  assert.equal(resolveFlockView('unknown'), 'current');
  assert.equal(resolveFlockView('past'), 'past');
  assert.equal(resolveFlockView('upcoming'), 'upcoming');
  assert.equal(flockHref('current'), '/flocks');
  assert.equal(flockHref('past'), '/flocks?view=past');
  assert.equal(flockHref('upcoming'), '/flocks?view=upcoming');
  assert.equal(flockHref('past', 3), '/flocks?view=past&page=3');
  assert.equal(flockHref('upcoming', 2), '/flocks?view=upcoming&page=2');
});

test('a transfer conserves the flock total while replacing its occupied sheds', () => {
  const [before] = toFlockOverview([
    flock([
      { shedId: 'source', liveBirdCount: 100 },
      { shedId: 'destination', liveBirdCount: 0 },
    ]),
  ]);
  const [after] = toFlockOverview([
    flock([
      { shedId: 'source', liveBirdCount: 60 },
      { shedId: 'destination', liveBirdCount: 40 },
    ]),
  ]);

  assert.equal(before.liveBirdCount, 100n);
  assert.equal(after.liveBirdCount, 100n);
  assert.deepEqual(after.placements, [
    { shedId: 'source', liveBirdCount: 60 },
    { shedId: 'destination', liveBirdCount: 40 },
  ]);
});

test('mortality reduces the total and zero balances leave no current sheds or fabricated stage', () => {
  const [reduced] = toFlockOverview([
    flock([
      { shedId: 'source', liveBirdCount: 50 },
      { shedId: 'destination', liveBirdCount: 40 },
    ]),
  ]);
  const [empty] = toFlockOverview([
    flock([
      { shedId: 'source', liveBirdCount: 0 },
      { shedId: 'destination', liveBirdCount: 0 },
    ]),
  ]);

  assert.equal(reduced.liveBirdCount, 90n);
  assert.equal(empty.liveBirdCount, 0n);
  assert.equal(empty.birdsHoused, 100);
  assert.deepEqual(empty.placements, []);
  assert.equal(empty.currentStage, null);
});

test('the first stage supplied by the latest-stage query preserves custom labels', () => {
  const [record] = toFlockOverview([
    flock(
      [{ shedId: 'source', liveBirdCount: 100 }],
      [
        {
          id: 'latest',
          stage: 'Layer · custom Barn 2',
          recorded_at: '2026-12-09T04:00:00Z',
        },
      ],
    ),
  ]);

  assert.equal(record.currentStage, 'Layer · custom Barn 2');
});

test('live totals aggregate large placement balances without number precision loss', () => {
  const [record] = toFlockOverview([
    flock([
      { shedId: 'one', liveBirdCount: 2_147_483_647 },
      { shedId: 'two', liveBirdCount: 2_147_483_647 },
    ]),
  ]);

  assert.equal(record.liveBirdCount, 4_294_967_294n);
});
