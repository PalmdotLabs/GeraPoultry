import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adminChangeSchema,
  activityReportSchema,
  postingReviewSchema,
} from '../src/index.ts';

const id = 'ab000000-0000-4000-8000-000000000001';
const token = 'a'.repeat(64);
test('reviewed changes require a known ledger, review token and nonblank reason', () => {
  const input = {
    action: 'posting',
    kind: 'customer_sales',
    id,
    token,
    submissionId: id,
    fields: null,
    reason: 'Duplicate dispatch',
  };
  assert.ok(adminChangeSchema.safeParse(input).success);
  for (const change of [
    { kind: 'profiles' },
    { token: 'stale' },
    { reason: '  ' },
    { submissionId: '' },
    { fields: { amount: 0 } },
    { actor: id },
  ]) {
    assert.equal(
      adminChangeSchema.safeParse({ ...input, ...change }).success,
      false,
    );
  }
  assert.equal(
    postingReviewSchema.safeParse({ token, entries: [], fields: {} }).success,
    false,
  );
});
test('dated counts preserve zero and explicit clearing and reject invalid dates or estimates', () => {
  const input = {
    action: 'hens',
    flock: id,
    shed: id,
    date: '2026-12-15',
    revision: 2,
    reason: 'Recount',
  };
  for (const hens of [0, 100, null])
    assert.ok(adminChangeSchema.safeParse({ ...input, hens }).success);
  for (const hens of [-1, 0.1, '14', 2147483648])
    assert.equal(
      adminChangeSchema.safeParse({ ...input, hens }).success,
      false,
    );
  assert.equal(
    adminChangeSchema.safeParse({ ...input, date: '2026-02-29', hens: 10 })
      .success,
    false,
  );
});
test('ledger reports preserve exact currency strings, including large receipts', () => {
  const entry = {
    id,
    sale_id: id,
    day: '2026-12-15',
    customer: 'Market',
    kind: 'Feed payment',
    due_on: null,
    outstanding: null,
  };
  const report = { choices: [], count: 1, summary: [] };
  const amount = '9007199254740993.01';
  assert.ok(
    activityReportSchema.safeParse({
      ...report,
      entries: [{ ...entry, amount }],
    }).success,
  );
  assert.equal(
    activityReportSchema.safeParse({
      ...report,
      entries: [{ ...entry, amount: Number(amount) }],
    }).success,
    false,
  );
});
