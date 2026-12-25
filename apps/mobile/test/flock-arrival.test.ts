import assert from 'node:assert/strict';
import test from 'node:test';
import {
  flockAllocation,
  remainingForPlacement,
  loadPurchaseSuppliers,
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

test('arrival can start in the current shed and allocate only the remaining birds explicitly', () => {
  const draft = { ...newFlockArrivalDraft('a', shedA), birdsHoused: '40' };
  const first = draft.placements[0];
  assert.equal(first.shedId, shedA);
  assert.equal(remainingForPlacement(draft, first), 40);
  first.birdCount = '30';
  const second = { rowId: 'b', shedId: shedB, birdCount: '' };
  draft.placements.push(second);
  assert.equal(remainingForPlacement(draft, first), null);
  assert.equal(remainingForPlacement(draft, second), 10);
  assert.equal(second.birdCount, '');
  first.birdCount = '41';
  assert.equal(remainingForPlacement(draft, second), null);
  first.birdCount = '1e1';
  assert.equal(remainingForPlacement(draft, second), null);
});

test('one registration carries the optional stage, exact purchase cost and all placements', () => {
  const purchase = {
    supplierId: shedA,
    purchasedOn: '2026-12-02',
    purchaseCost: '123.4500',
  };
  const draft = { ...splitDraft(), stage: 'Chicks' as const, purchase };
  const request = parseFlockArrival(draft, submissionId).data!;
  assert.deepEqual(request.purchase, purchase);
  assert.equal(request.initialStage, 'Chicks');
  assert.equal(request.placements.length, 2);
  assert.equal(request.submissionId, submissionId);
  assert.equal('customStage' in request, false);
  for (const purchaseCost of ['', '-1', '2e3', '1.2.3']) {
    assert.equal(
      parseFlockArrival(
        { ...draft, purchase: { ...purchase, purchaseCost } },
        submissionId,
      ).success,
      false,
    );
  }
  assert.equal(
    parseFlockArrival(
      { ...draft, purchase: { ...purchase, supplierId: '' } },
      submissionId,
    ).success,
    false,
  );
  assert.equal(
    parseFlockArrival(
      { ...draft, stage: 'Custom', customStage: '   ' },
      submissionId,
    ).success,
    false,
  );
  assert.equal(
    parseFlockArrival(
      { ...draft, stage: 'Custom', customStage: '  Starter  ' },
      submissionId,
    ).data?.initialStage,
    'Starter',
  );
  assert.equal(
    parseFlockArrival(
      { ...draft, stage: '', customStage: 'Starter' },
      submissionId,
    ).data?.initialStage,
    undefined,
  );
});

test('supplier picker reads all pages, deduplicates repeated IDs and carries navigation cancellation', async () => {
  const controller = new AbortController();
  const pages: number[] = [];
  const result = await loadPurchaseSuppliers(
    {
      async listPurchaseSuppliers({ page = 1, signal } = {}) {
        assert.equal(signal, controller.signal);
        pages.push(page);
        return page === 1
          ? Array.from({ length: 100 }, (_, n) => ({
              id: String(n),
              name: String(n),
            }))
          : [
              { id: '99', name: '99' },
              { id: '100', name: '100' },
            ];
      },
    },
    controller.signal,
  );
  assert.deepEqual(pages, [1, 2]);
  assert.equal(result.length, 101);
  controller.abort();
  assert.deepEqual(
    await loadPurchaseSuppliers(
      {
        async listPurchaseSuppliers() {
          throw Error('Unexpected read');
        },
      },
      controller.signal,
    ),
    [],
  );
});
