import test from 'node:test';
import assert from 'node:assert/strict';
import {
  brokerWriteSchema,
  ingredientPurchaseRequestSchema,
} from '../src/index';
import {
  afterPayment,
  materialPreview,
  correctionPreview,
} from '../src/quantities';

const id = 'b1000000-0000-4000-8000-000000000001';
test('each brokerage method charges the supplier amount once, rounding calculated money to paise', () => {
  for (const [method, value, fee, total] of [
    ['fixed', '100', '100.00', '4350'],
    ['kg', '0.40', '100.00', '4350'],
    ['quintal', '40', '100.00', '4350'],
    ['percent', '2', '85.00', '4335'],
  ]) {
    const p = materialPreview(
      '250',
      { materialRate: '17' },
      { brokerId: id, method, value },
    );
    assert.equal(p?.fee, fee);
    assert.equal(p?.total, total);
    assert.equal(p?.material, '4250.00');
  }
  assert.equal(materialPreview('250', { purchaseCost: '4251' })?.rate, '17.00');
  assert.equal(
    materialPreview('1.5', { materialRate: '0.11' })?.material,
    '0.17',
  );
  assert.equal(materialPreview('0', { purchaseCost: '120' }), undefined);
});
test('purchase requests require one price and complete broker details', () => {
  const base = {
    action: 'purchase',
    ingredientId: id,
    supplierId: id,
    submissionId: id,
    purchasedOn: '2026-12-25',
    quantityKg: '1',
  };
  const valid = (input: object) =>
    ingredientPurchaseRequestSchema.safeParse({ ...base, ...input }).success;
  assert.ok(valid({ purchaseCost: '1' }));
  assert.ok(valid({ materialRate: '1.234' }));
  assert.ok(!valid({}));
  assert.ok(!valid({ purchaseCost: '1', materialRate: '1' }));
  assert.ok(
    !valid({ purchaseCost: '1', brokerage: { brokerId: id, value: '1' } }),
  );
});
test('payments and corrections carry advances forward with explicit warnings', () => {
  assert.equal(afterPayment('300', '500'), '-200');
  assert.equal(afterPayment('-200', '0.01'), '-200.01');
  assert.match(
    correctionPreview(
      { balance: '300', name: 'A', charge: '400', paid: '0' },
      null,
    ),
    /₹100.00 advance.*Warning/,
  );
  const pay = {
    action: 'pay',
    paidOn: '2026-12-25',
    brokerId: id,
    submissionId: id,
    amount: '1',
  };
  assert.ok(
    brokerWriteSchema.safeParse({ ...pay, remarks: 'a'.repeat(500) }).success,
  );
  for (const values of [
    { amount: '0' },
    { amount: '1.001' },
    { remarks: 'a'.repeat(501) },
  ])
    assert.ok(!brokerWriteSchema.safeParse({ ...pay, ...values }).success);
});
