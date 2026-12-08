import assert from 'node:assert/strict';
import test from 'node:test';
import type { FlockList } from '@poultry/validation';
import {
  loadBirdCounts,
  loadCollections,
  type Collection,
} from '../src/farm/overview';

test('farm-day records span pages, exclude other dates, and stop at older rows', async () => {
  const date = '2026-12-08';
  const collection = (id: string, collectionDate = date): Collection => ({
    id,
    collectionDate,
    shift: 'Morning',
    shedId: 'shed',
    flockId: null,
    gradeId: 'grade',
    goodEggCount: 30,
    crackedEggCount: 1,
    dirtyEggCount: 0,
    totalEggCount: 31,
  });
  const pages: number[] = [];
  const result = await loadCollections(
    {
      async listEggCollections({ page = 1 } = {}) {
        pages.push(page);
        return {
          page,
          perPage: 100,
          total: 300,
          collections:
            page === 1
              ? [
                  collection('future', '2026-12-09'),
                  ...Array.from({ length: 99 }, (_, i) =>
                    collection(String(i)),
                  ),
                ]
              : [collection('last'), collection('old', '2026-12-07')],
        };
      },
    },
    date,
    new AbortController().signal,
  );

  assert.deepEqual(pages, [1, 2]);
  assert.equal(result.length, 100);
  assert.equal(
    result.reduce((total, row) => total + row.totalEggCount, 0),
    3100,
  );
});

test('bird overview uses current placements instead of original housing counts', async () => {
  const flock: FlockList['flocks'][number] = {
    id: 'flock',
    batchCode: 'Batch 1',
    breedId: 'breed',
    arrivalDate: '2026-12-08',
    ageAtArrival: 1,
    ageUnit: 'days',
    birdsHoused: 100,
    placements: [{ shedId: 'source', birdCount: 100 }],
  };
  const rows = await loadBirdCounts(
    {
      async listFlocks() {
        return { flocks: [flock], page: 1, perPage: 100, total: 1 };
      },
      async getFlockLiveCounts(flockId) {
        assert.equal(flockId, flock.id);
        return {
          flockId,
          placements: [
            { shedId: 'source', liveBirdCount: 70, initialBirdCount: 100 },
            { shedId: 'destination', liveBirdCount: 25, initialBirdCount: 0 },
          ],
        };
      },
    },
    new AbortController().signal,
  );
  assert.deepEqual(
    rows.map(({ shedId, count }) => [shedId, count]),
    [
      ['source', 70],
      ['destination', 25],
    ],
  );
});
