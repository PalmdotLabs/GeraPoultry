import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClientError, type ApiClient } from '@poultry/api-client';
import { farmRecovery, mayResume } from '../src/farm/farm-recovery';
import type { OperationData } from '@poultry/validation';
import {
  allowed,
  editEntry,
  emptyEntry,
  prepareOperation,
  salePreview,
  type Entry,
  type Draft,
} from '../src/farm/operations';
import { operationRecovery } from '../src/farm/operation-recovery';
import { observeConnectivity } from '../src/farm/read-timeout';
const item = 'd7000000-0000-4000-8000-000000000001',
  customer = 'd7000000-0000-4000-8000-000000000002',
  submissionId = 'd7000000-0000-4000-8000-000000000003';
const draft = {
  ...emptyEntry(),
  date: '2026-12-28',
  item,
  customer,
  supplier: customer,
  trays: '1',
  loose: '2',
  packaging: 'plastic',
  loosePrice: '5.25',
  plastic: '1',
  paper: '0',
  price: '5.25',
  term: 'credit',
  days: '7',
  amount: '68.00',
  quantity: '25',
  method: 'Cash',
  kind: 'damaged',
  source: 'QA',
};
function prepare(view: Entry, fields: Partial<Draft> = {}, available = '100') {
  const setup: OperationData = {
    view,
    items: [{ id: item, name: 'QA', available }],
    customers: [{ id: customer, name: 'QA' }],
    records: [],
    prices: [],
  };
  return prepareOperation(
    view,
    { ...draft, ...fields },
    setup,
    setup.customers,
    submissionId,
  );
}
test('egg dispatch balances full trays and clears stale prices', () => {
  assert.deepEqual(salePreview('eggSale', draft), {
    count: 32,
    qty: '32',
    due: '2027-01-04',
    total: '168.00',
  });
  const sale = prepare('eggSale');
  assert.ok(
    typeof sale !== 'string' && sale.action === 'sale' && 'eggCount' in sale,
  );
  assert.equal(sale.eggCount, 32);
  assert.equal(sale.plasticTrayCount, 1);
  assert.equal(sale.paperTrayCount, 0);
  assert.equal(editEntry(draft, 'customer', 'other').price, '');
  assert.equal(editEntry(draft, 'item', 'other').price, '');
  assert.equal(editEntry(draft, 'date', '2027-01-05').days, '');
  for (const fields of [
    { loose: '30' },
    { days: '-2' },
    { price: '-2' },
    { term: 'custom', due: '2026-11-01' },
    { packaging: 'mixed', plastic: '2.5' },
  ])
    assert.equal(typeof prepare('eggSale', fields), 'string');
  assert.equal(typeof prepare('eggSale', {}, '31'), 'string');
  assert.equal(typeof prepare('feedSale', {}, '24.99'), 'string');
  assert.equal(
    salePreview('feedSale', { ...draft, quantity: '1.5', price: '0.11' }).total,
    '0.17',
  );
});
test('purchases and expenses use exact API values, optional medicine quantities and independent permissions', () => {
  for (const view of [
    'ingredient',
    'medicine',
    'vaccine',
    'paper',
    'expense',
    'eggPurchase',
    'tray',
    'feedSale',
    'payment',
  ] as const)
    assert.equal(typeof prepare(view), 'object', view);
  assert.equal(typeof prepare('medicine', { quantity: '' }), 'object');
  assert.equal(typeof prepare('ingredient', { quantity: '' }), 'string');
  assert.equal(typeof prepare('paper', { quantity: '1.1' }), 'string');
  assert.equal(typeof prepare('payment', { amount: '68.001' }), 'string');
  assert.equal(typeof prepare('payment', {}, '67.99'), 'string');
  assert.equal(typeof prepare('tray', { kind: 'adjustment' }), 'string');
  assert.equal(allowed('ingredients', ['purchases.create']), false);
  assert.equal(allowed('eggPurchase', ['purchases.create']), false);
  assert.equal(
    allowed('eggPurchase', ['purchases.create', 'farm.setup.read']),
    true,
  );
  assert.equal(allowed('receivables', ['payments.create']), false);
  assert.equal(allowed('payment', ['payments.create']), true);
});
const batch = {
  submissionId,
  formulaVersionId: item,
  producedOn: '2026-12-17',
  producedKg: '40',
};
test('unconfirmed batches survive restart and block replacement until the exact request returns a receipt', async () => {
  const store = storage();
  const calls: unknown[] = [];
  const api = {
    recordFeedProduction: async (input: unknown) => {
      calls.push(input);
      if (calls.length === 1) throw Error('Connection lost');
      if (calls.length === 2)
        throw new ApiClientError({
          status: 409,
          code: 'CONFLICT',
          message: 'Check record',
        });
      return { id: item };
    },
  } as unknown as ApiClient;
  await assert.rejects(
    farmRecovery(store).protect(api, 'a').recordFeedProduction(batch),
    /Connection lost/,
  );
  const resumed = farmRecovery(store);
  const job = await resumed.read('a', 'batch');
  assert.ok(job);
  assert.equal(await resumed.read('b', 'batch'), null);
  assert.equal(mayResume(job, ['purchases.read']), false);
  assert.equal(mayResume(job, ['feed.production.create']), true);
  await assert.rejects(
    resumed
      .protect(api, 'a')
      .recordFeedProduction({ ...batch, submissionId: customer }),
    /Review/,
  );
  const signal = new AbortController().signal;
  await assert.rejects(resumed.retry(api, 'a', job, signal), /Check record/);
  assert.deepEqual(await resumed.read('a', 'batch'), job);
  await resumed.retry(api, 'a', job, signal);
  assert.equal(await resumed.read('a', 'batch'), null);
  await assert.rejects(
    resumed.retry(api, 'a', job, signal),
    /no longer pending/,
  );
  assert.deepEqual(calls, [batch, batch, batch]);
});
test('farm submissions cannot send when device protection fails or another tap is saving', async () => {
  const store = storage();
  let count = 0;
  const api = {
    recordFeedProduction: async () => {
      count++;
      return { id: item };
    },
  } as unknown as ApiClient;
  const bad = farmRecovery({
    ...store,
    setItemAsync: async () => {
      throw Error('Locked');
    },
  }).protect(api, 'a');
  await assert.rejects(bad.recordFeedProduction(batch), /Nothing was sent/);
  assert.equal(count, 0);
  const good = farmRecovery(store).protect(api, 'a');
  const results = await Promise.allSettled([
    good.recordFeedProduction(batch),
    good.recordFeedProduction(batch),
  ]);
  assert.deepEqual(
    results.map((r) => r.status),
    ['fulfilled', 'rejected'],
  );
  assert.equal(count, 1);
});
test('editable drafts restore before posting, stay separate by direction and cannot replace an uncertain request', async () => {
  const store = storage();
  const first = farmRecovery(store);
  const d = {
    formulaVersionId: item,
    producedOn: batch.producedOn,
    producedKg: '4',
  };
  await first.edit('a', 'batch', d);
  const next = farmRecovery(store);
  assert.deepEqual(await next.load('a', 'batch'), { kind: 'batch', draft: d });
  assert.equal(await next.load('b', 'batch'), null);
  const movement = {
    formulaId: item,
    shedId: customer,
    movedOn: batch.producedOn,
    quantityKg: '',
    direction: 'return',
  };
  await next.edit('a', 'returnFeed', movement);
  await assert.rejects(next.edit('a', 'movement', movement));
  assert.equal(await next.load('a', 'movement'), null);
  assert.deepEqual(await next.load('a', 'returnFeed'), {
    kind: 'returnFeed',
    draft: movement,
  });
  await next.edit('a', 'returnFeed', null);
  assert.equal(await next.load('a', 'returnFeed'), null);
  const reject = {
    recordFeedProduction: async () => {
      throw new ApiClientError({
        code: 'CONFLICT',
        status: 409,
        message: 'Shortage',
      });
    },
  } as unknown as ApiClient;
  await assert.rejects(
    next.protect(reject, 'a').recordFeedProduction(batch),
    /Shortage/,
  );
  assert.deepEqual(await next.load('a', 'batch'), { kind: 'batch', draft: d });
  const lost = {
    recordFeedProduction: async () => {
      throw Error('Timeout');
    },
  } as unknown as ApiClient;
  await assert.rejects(
    next.protect(lost, 'a').recordFeedProduction(batch),
    /Timeout/,
  );
  await assert.rejects(next.edit('a', 'batch', null), /pending/);
  assert.deepEqual((await next.read('a', 'batch'))?.input, batch);
});
function storage() {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      items.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      items.delete(key);
    },
  };
}
test('protected drafts survive restart, stay isolated and retry only the original exact payload after uncertain saves', async () => {
  const store = storage();
  const first = operationRecovery(store);
  const request = prepare('ingredient');
  assert.ok(typeof request !== 'string');
  await first.edit('one', 'ingredient', draft);
  const entry = {
    draft,
    request,
    status: 'Unconfirmed' as const,
    summary: 'QA',
  };
  await assert.rejects(
    first.submit('one', 'ingredient', entry, async () => {
      throw Error('Lost response');
    }),
  );
  const restored = operationRecovery(store);
  assert.equal(
    (await restored.read('one', 'ingredient'))?.status,
    'Unconfirmed',
  );
  assert.equal(await restored.read('two', 'ingredient'), null);
  await assert.rejects(restored.edit('one', 'ingredient', null));
  await assert.rejects(
    restored.submit('one', 'ingredient', entry, async () => {
      throw new ApiClientError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Denied',
      });
    }),
  );
  assert.equal(
    (await restored.read('one', 'ingredient'))?.status,
    'Unconfirmed',
  );
  const altered = prepare('ingredient', { amount: '71.00' });
  assert.ok(typeof altered !== 'string');
  await restored.submit(
    'one',
    'ingredient',
    { ...entry, request: altered },
    async (r) => {
      assert.deepEqual(r, request);
      return { id: item };
    },
  );
  assert.equal(await restored.read('one', 'ingredient'), null);
});
test('unreadable records and failed checkpoints prevent posting', async () => {
  const store = storage();
  const rec = operationRecovery(store);
  const request = prepare('payment');
  assert.ok(typeof request !== 'string');
  await rec.edit('one', 'payment', draft);
  store.items.set([...store.items.keys()][0], 'corrupt');
  let calls = 0;
  const submit = () =>
    rec.submit(
      'one',
      'payment',
      { request, draft, status: 'Unconfirmed', summary: 'QA' },
      async () => {
        calls++;
        return { id: item };
      },
    );
  await assert.rejects(submit());
  store.items.clear();
  store.setItemAsync = async () => {
    throw Error('full');
  };
  await assert.rejects(submit());
  assert.equal(calls, 0);
});
test('API connectivity reflects network loss and recovery without turning navigation cancellation into an outage', async () => {
  const seen: boolean[] = [];
  const request = observeConnectivity(
    async (url) => {
      if (url === 'offline') throw Error('network');
      return new Response(null, { status: Number(url) });
    },
    (v) => seen.push(v),
  );
  await assert.rejects(request('offline'));
  await request('503');
  await request('200');
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(request('offline', { signal: controller.signal }));
  assert.deepEqual(seen, [false, false, true]);
});

test('mixed sale allocates remaining trays to paper and requires loose pricing', () => {
  const mixed = {
    trays: '10',
    loose: '1',
    packaging: 'mixed',
    plastic: '6',
    price: '6',
    paperPrice: '5.25',
    loosePrice: '7',
  };
  assert.equal(salePreview('eggSale', { ...draft, ...mixed }).total, '1717.00');
  const r = prepare('eggSale', mixed, '301');
  assert.ok(typeof r !== 'string' && r.action === 'sale' && 'rates' in r);
  assert.equal(r.paperTrayCount, 4);
  assert.deepEqual(r.rates, { plastic: '6', paper: '5.25', loose: '7' });
  for (const change of [
    { plastic: '11' },
    { plastic: '0' },
    { plastic: '10' },
    { loosePrice: '' },
    { paperPrice: '0' },
  ])
    assert.equal(
      typeof prepare('eggSale', { ...mixed, ...change }, '301'),
      'string',
    );
});
