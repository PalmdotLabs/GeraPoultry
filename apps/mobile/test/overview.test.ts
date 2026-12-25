import assert from 'node:assert/strict';
import test from 'node:test';
import type { FlockList } from '@poultry/validation';
import {
  loadBirdCounts,
  loadDoseReminders,
  scopedRows,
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

const placements = [
  { flockId: 'a', batch: 'Alpha', shedId: 'north', count: 30 },
  { flockId: 'a', batch: 'Alpha', shedId: 'south', count: 10 },
  { flockId: 'b', batch: 'Beta', shedId: 'south', count: 20 },
];

test('a selected shed never broadens to farm totals, even with no matching placement', () => {
  assert.deepEqual(
    scopedRows(placements, 'south').map((p) => p.count),
    [10, 20],
  );
  assert.deepEqual(scopedRows(placements, 'retired'), []);
  assert.deepEqual(scopedRows(placements, ''), placements);
  assert.deepEqual(
    scopedRows([{ shedId: 'north', totalEggCount: 0 }], 'north'),
    [{ shedId: 'north', totalEggCount: 0 }],
  );
});

test('one schedule per split flock, only assigned pending doses, ordered against the server date', async () => {
  const calls: string[] = [];
  const controller = new AbortController();
  const due = {
    id: 'dose1',
    vaccineName: 'QA',
    vaccineId: 'v',
    doseLabel: 'First',
    dueDate: '2026-12-16',
    vaccinationDate: null,
    reminderVisible: true,
  };
  const result = await loadDoseReminders(
    {
      async getFlockVaccinationSchedule(id, options) {
        calls.push(id);
        assert.equal(options?.signal, controller.signal);
        return {
          asOf: '2026-12-16',
          doses:
            id === 'a'
              ? [
                  due,
                  { ...due, id: 'dose2', reminderVisible: false },
                  { ...due, id: 'dose3', vaccinationDate: '2026-12-15' },
                  { ...due, id: 'dose4', dueDate: null },
                  { ...due, id: 'dose5', dueDate: '2026-12-17' },
                ]
              : [{ ...due, dueDate: '2026-12-13' }],
        };
      },
    },
    placements,
    controller.signal,
  );
  assert.deepEqual(calls, ['a', 'b']);
  assert.deepEqual(
    result.map((r) => [r.flockId, r.scheduleId, r.status]),
    [
      ['b', 'dose1', 'Overdue'],
      ['a', 'dose1', 'Due today'],
      ['a', 'dose5', 'Upcoming'],
    ],
  );
});

test('a failed schedule cannot be mistaken for no reminders, cancellation stops new requests', async () => {
  const controller = new AbortController();
  let calls = 0;
  const api = {
    async getFlockVaccinationSchedule() {
      calls++;
      throw new Error('Unavailable');
    },
  };
  await assert.rejects(
    loadDoseReminders(api, placements, controller.signal),
    /Unavailable/,
  );
  controller.abort();
  await loadDoseReminders(api, placements, controller.signal);
  assert.equal(calls, 2);
});
