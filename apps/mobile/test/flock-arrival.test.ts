import assert from 'node:assert/strict';
import test from 'node:test';
import {
  flockAllocation,
  newFlockArrivalDraft,
  parseFlockArrival,
} from '../src/farm/flock-arrival';

const shedA = '13fe9ebc-a704-460d-8675-a55bac39db7f';
const shedB = '74f95aac-a6db-4c14-8da4-f94522d48bc2';
const submissionId = '3ba857b4-70c5-4e07-b020-7780afc74902';

function splitDraft() {
  return {
    ...newFlockArrivalDraft('first'),
    batchCode: ' Batch 21 ',
    breedId: '493726d5-7ab3-447b-8f8b-3b9c94a2a59b',
    arrivalDate: '2026-12-03',
    ageAtArrival: '0',
    birdsHoused: '150',
    placements: [
      { rowId: 'first', shedId: shedA, birdCount: '65' },
      { rowId: 'second', shedId: shedB, birdCount: '85' },
    ],
  };
}

test('new mobile flock drafts receive distinct batch codes', () => {
  const first = newFlockArrivalDraft(shedA);
  const second = newFlockArrivalDraft(shedB);
  assert.match(first.batchCode, /^FLK-[A-F0-9]{16}$/);
  assert.match(second.batchCode, /^FLK-[A-F0-9]{16}$/);
  assert.notEqual(first.batchCode, second.batchCode);
});

test('mobile flock arrival sends the reconciled split without UI row IDs', () => {
  const draft = splitDraft();
  assert.deepEqual(flockAllocation(draft), { allocated: 150, remaining: 0 });
  assert.deepEqual(parseFlockArrival(draft, submissionId).data, {
    batchCode: 'Batch 21',
    breedId: draft.breedId,
    arrivalDate: draft.arrivalDate,
    ageAtArrival: 0,
    ageUnit: 'days',
    birdsHoused: 150,
    placements: [
      { shedId: shedA, birdCount: 65 },
      { shedId: shedB, birdCount: 85 },
    ],
    submissionId,
  });
});

test('mobile flock arrival rejects duplicate sheds and incomplete allocations', () => {
  const draft = splitDraft();
  draft.placements[1].shedId = shedA;
  assert.equal(parseFlockArrival(draft, submissionId).success, false);
  draft.placements[1].shedId = shedB;
  draft.placements[1].birdCount = '80';
  assert.deepEqual(flockAllocation(draft), { allocated: 145, remaining: 5 });
  assert.equal(parseFlockArrival(draft, submissionId).success, false);
  draft.placements[1].birdCount = '8.5e1';
  assert.equal(flockAllocation(draft), null);
  assert.equal(parseFlockArrival(draft, submissionId).success, false);
});
