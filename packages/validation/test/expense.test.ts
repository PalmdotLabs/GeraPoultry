import assert from 'node:assert/strict';
import test from 'node:test';
import { correctExpenseAmountRequestSchema } from '../src/index.ts';

const correction = {
  expenseId: 'cb0c3f8c-e4d4-4941-aa5d-d1b9b127d64a',
  expectedVersion: 0,
  amount: '0.40',
  reason: 'Supplier receipt corrected',
  submissionId: 'f67eb1a1-df3f-49db-a14d-0ed5fbb550a8',
};

test('expense amount correction accepts exact decimals and trims the audit reason', () => {
  assert.deepEqual(
    correctExpenseAmountRequestSchema.parse({
      ...correction,
      reason: '  Supplier receipt corrected  ',
    }),
    correction,
  );
});

test('expense amount correction rejects unsafe values and unknown fields', () => {
  for (const amount of ['0', '0.000', '-1', '1e2', 'NaN', 'Infinity', '']) {
    assert.equal(
      correctExpenseAmountRequestSchema.safeParse({ ...correction, amount })
        .success,
      false,
      amount,
    );
  }
  for (const expectedVersion of [-1, 0.5, 2_147_483_648]) {
    assert.equal(
      correctExpenseAmountRequestSchema.safeParse({
        ...correction,
        expectedVersion,
      }).success,
      false,
      String(expectedVersion),
    );
  }
  for (const reason of ['', '   ', 'x'.repeat(501)]) {
    assert.equal(
      correctExpenseAmountRequestSchema.safeParse({ ...correction, reason })
        .success,
      false,
    );
  }
  assert.equal(
    correctExpenseAmountRequestSchema.safeParse({
      ...correction,
      expenseDate: '2026-12-10',
    }).success,
    false,
  );
});
