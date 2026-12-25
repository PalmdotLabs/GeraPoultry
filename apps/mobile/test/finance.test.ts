import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiClient } from '@poultry/api-client';
import type { BrokerWrite } from '@poultry/validation';
import {
  editEntry,
  emptyEntry,
  prepareOperation,
} from '../src/farm/operations';
import { employeeHome } from '../src/farm/employee-home';
import { financeRecovery } from '../src/farm/finance-recovery';
import { operationRecovery } from '../src/farm/operation-recovery';

const id = 'b1000000-0000-4000-8000-000000000001',
  submissionId = 'b1000000-0000-4000-8000-000000000002';
const rows = [{ id, name: 'Fixture', available: '100' }];
const date = '2026-12-25';
const entry = {
  ...emptyEntry(),
  item: id,
  supplier: id,
  date,
  quantity: '250',
  amount: '4251',
};
function memory() {
  const data = new Map<string, string>();
  return {
    async getItemAsync(key: string) {
      return data.get(key) ?? null;
    },
    async setItemAsync(key: string, value: string) {
      data.set(key, value);
    },
    async deleteItemAsync(key: string) {
      data.delete(key);
    },
  };
}
test('switching price views keeps the exact total until a rate is edited', () => {
  const prepare = (d: typeof entry) =>
    prepareOperation(
      'ingredient',
      d,
      {
        view: 'ingredient',
        items: rows,
        customers: [],
        records: [],
        prices: [],
        brokers: rows,
      },
      rows,
      submissionId,
    );
  const rate = editEntry(entry, 'priceMode', 'rate');
  const first = prepare(rate);
  assert.ok(typeof first !== 'string' && 'purchaseCost' in first);
  assert.equal(first.purchaseCost, '4251');
  const changed = editEntry(rate, 'amount', '17');
  const second = prepare({
    ...changed,
    broker: id,
    brokerageMethod: 'kg',
    brokerageValue: '0.4',
  });
  assert.ok(typeof second !== 'string' && 'materialRate' in second);
  assert.equal(second.materialRate, '17');
  assert.equal(second.purchaseCost, undefined);
  assert.equal(second.brokerage?.method, 'kg');
  assert.equal(typeof prepare({ ...changed, broker: submissionId }), 'string');
});
test('customer payment notes survive submission and the outstanding amount still caps receipts', () => {
  const pay = (amount: string) =>
    prepareOperation(
      'payment',
      { ...entry, amount, remarks: '  UPI reference  ' },
      { view: 'payment', items: rows, customers: [], records: [], prices: [] },
      [],
      submissionId,
    );
  const request = pay('100');
  assert.ok(typeof request !== 'string' && request.action === 'payment');
  assert.equal(request.remarks, 'UPI reference');
  assert.equal(typeof pay('100.01'), 'string');
});
test('older ingredient drafts restore as direct purchases with the total intact', async () => {
  const store = memory();
  const draft: Record<string, string> = { ...entry };
  for (const key of [
    'priceMode',
    'priceSource',
    'broker',
    'brokerageMethod',
    'brokerageValue',
  ])
    delete draft[key];
  await store.setItemAsync(
    'operations.v1.user.ingredient',
    JSON.stringify({
      owner: 'user',
      view: 'ingredient',
      draft,
      status: 'Draft',
    }),
  );
  assert.deepEqual(
    (await operationRecovery(store).read('user', 'ingredient'))?.draft,
    entry,
  );
});
test('broker drafts are isolated, and a lost response retries the original payment exactly once', async () => {
  const store = memory();
  const jobs = financeRecovery(store);
  const draft = { paidOn: date, remarks: 'Advance', amount: '125' };
  await Promise.all([
    jobs.editDraft('user', id, { ...draft, amount: '12' }),
    jobs.editDraft('user', id, draft),
  ]);
  assert.deepEqual(await jobs.readDraft('user', id), draft);
  assert.equal(await jobs.readDraft('other', id), null);
  assert.equal(await jobs.readDraft('user', submissionId), null);
  const pay: BrokerWrite = {
    ...draft,
    action: 'pay',
    brokerId: id,
    submissionId,
    confirmedBalance: '100',
  };
  const calls: unknown[] = [];
  const api = {
    saveFinance: async (input: unknown) => {
      calls.push(input);
      if (calls.length === 1) throw Error('offline');
      return id;
    },
  } as unknown as ApiClient;
  await assert.rejects(jobs.send(api, 'user', pay), /offline/);
  const restart = financeRecovery(store);
  assert.deepEqual(await restart.read('user'), pay);
  await assert.rejects(
    restart.send(api, 'user', { ...pay, submissionId: id }),
    /pending/,
  );
  await restart.send(api, 'user', pay);
  assert.deepEqual(calls, [pay, pay]);
  assert.equal(await restart.read('user'), null);
  assert.equal(await restart.readDraft('user', id), null);
});
test('purchase access does not expose broker balances or admin review on mobile', () => {
  const tasks = (permissions: string[], admin = false) =>
    employeeHome(permissions, admin)
      .workGroups.find((g) => g.label === 'Finance and reports')!
      .actions.filter((a) => a.enabled)
      .map((a) => a.task);
  assert.deepEqual(tasks(['purchases.create', 'admin.access']), []);
  assert.deepEqual(
    tasks(
      ['brokers.read', 'receivables.read', 'purchases.read', 'admin.access'],
      true,
    ),
    ['brokerLedger', 'customerLedger', 'materialLedger', 'financeChanges'],
  );
});
