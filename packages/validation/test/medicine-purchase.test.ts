import assert from 'node:assert/strict';
import test from 'node:test';
import { correctMedicinePurchaseCostRequestSchema } from '../src/index.ts';

const correction = {
  purchaseId: 'cb0c3f8c-e4d4-4941-aa5d-d1b9b127d64a',
  expectedVersion: 0,
  purchaseCost: '0.00',
  reason: 'Supplier credit note received',
  submissionId: 'f67eb1a1-df3f-49db-a14d-0ed5fbb550a8',
};

test('medicine purchase cost correction allows an exact zero cost and trims the reason', () => {
  assert.deepEqual(
    correctMedicinePurchaseCostRequestSchema.parse({
      ...correction,
      purchaseCost: ' 0.00 ',
      reason: '  Supplier credit note received  ',
    }),
    correction,
  );
});

test('medicine purchase cost correction rejects unsafe values and out-of-scope fields', () => {
  for (const purchaseCost of ['-1', '1e2', 'NaN', 'Infinity', '', '1.']) {
    assert.equal(
      correctMedicinePurchaseCostRequestSchema.safeParse({
        ...correction,
        purchaseCost,
      }).success,
      false,
      purchaseCost,
    );
  }
  for (const expectedVersion of [-1, 0.5, 2_147_483_648]) {
    assert.equal(
      correctMedicinePurchaseCostRequestSchema.safeParse({
        ...correction,
        expectedVersion,
      }).success,
      false,
      String(expectedVersion),
    );
  }
  for (const reason of ['', '   ', 'x'.repeat(501)]) {
    assert.equal(
      correctMedicinePurchaseCostRequestSchema.safeParse({
        ...correction,
        reason,
      }).success,
      false,
    );
  }
  assert.equal(
    correctMedicinePurchaseCostRequestSchema.safeParse({
      ...correction,
      quantity: '2',
    }).success,
    false,
  );
});
