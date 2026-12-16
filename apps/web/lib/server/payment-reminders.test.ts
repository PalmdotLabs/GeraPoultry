import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@poultry/types';
import {
  paymentReminders,
  ageing,
  readOpenSales,
  receivablesHref,
  reminderTotal,
  type OpenSale,
} from './payment-reminders';

const today = '2026-12-16';

function sale(
  id: string,
  due: string,
  amount: string,
  kind: OpenSale['kind'] = 'egg',
): OpenSale {
  return {
    id,
    kind,
    customer_name: 'Sample',
    due_on: due,
    sold_on: '2026-11-30',
    paid_amount: '0.00',
    outstanding: amount,
    total_amount: amount,
    payment_terms: 'credit',
    overdue: due < today,
  };
}

test('due dates switch at the farm day boundary, with open balances only', () => {
  const late = sale('a', '2026-12-15', '123.45');
  const feed = sale('b', today, '34.10', 'feed');
  const future = sale('c', '2026-12-17', '1');
  const groups = paymentReminders([late, feed, future], today);
  assert.deepEqual(groups, { overdue: [late], today: [feed] });
  assert.deepEqual(paymentReminders([feed, future], '2026-12-17'), {
    overdue: [feed],
    today: [future],
  });
  const partial = { ...late, paid_amount: '23.44', outstanding: '100.01' };
  assert.equal(
    reminderTotal(paymentReminders([partial], today).overdue),
    '₹100.01',
  );
  assert.equal(reminderTotal(paymentReminders([], today).overdue), '₹0.00');
});

test('totals retain paise and Indian digit grouping beyond safe integers', () => {
  assert.equal(
    reminderTotal([
      sale('a', today, '12345678901234567.9'),
      sale('b', today, '0.11'),
    ]),
    '₹12,34,56,78,90,12,34,568.01',
  );
});

test('drilling down to an individual payment keeps both reminder filters', () => {
  assert.equal(receivablesHref('all', 'all'), '/receivables');
  assert.equal(receivablesHref('all', 'today'), '/receivables?due=today');
  assert.equal(
    receivablesHref('feed', 'overdue', 'abc'),
    '/receivables?type=feed&due=overdue&entry=new&sale=abc',
  );
});

function fixture(respond: (url: URL) => Response) {
  return createClient<Database>('http://localhost:54321', 'test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (url) => respond(new URL(String(url))) },
  });
}

function page(rows: OpenSale[], total: number) {
  return Response.json(rows, {
    headers: {
      'Content-Range':
        (rows.length ? '0-' + (rows.length - 1) : '*') + '/' + total,
    },
  });
}

test('both sale types survive server row limits without double counting the feed subset', async () => {
  const a = sale('1', '2026-12-10', '99.00');
  const b = sale('2', today, '101.50', 'feed');
  const requests: URL[] = [];
  const db = fixture((url) => {
    requests.push(url);
    if (url.pathname.endsWith('get_feed_open_sales')) return page([b], 1);
    return page([url.searchParams.get('offset') === '0' ? a : b], 2);
  });
  assert.deepEqual(await readOpenSales(db, today, 'all', true), [a, b]);
  assert.equal(requests.length, 3);
  for (const url of requests) {
    assert.equal(url.searchParams.get('due_on'), 'lte.' + today);
    assert.equal(url.searchParams.get('order'), 'due_on.asc,id.asc');
  }
  assert.deepEqual(await readOpenSales(db, today, 'egg'), [a]);
  assert.deepEqual(await readOpenSales(db, today, 'feed'), [b]);
  assert.equal(requests.at(-1)?.searchParams.has('due_on'), false);
});

test('an empty ledger differs from missing or inconsistent payment data', async () => {
  const a = sale('1', today, '2.00');
  assert.deepEqual(
    await readOpenSales(
      fixture(() => page([], 0)),
      today,
      'all',
    ),
    [],
  );
  for (const respond of [
    () => new Response(null, { status: 403 }),
    () => Response.json([]),
    () => page([], 1),
    () => page([a], 2),
    () => page([{ ...a, outstanding: '3.141' }], 1),
    (url: URL) =>
      url.pathname.endsWith('get_feed_open_sales') ? page([a], 1) : page([], 0),
  ])
    assert.equal(await readOpenSales(fixture(respond), today, 'all'), null);
});

test('age bands use the outstanding amount and exclude today and future sales', () => {
  const dates = [
    '2026-12-17',
    '2026-12-16',
    '2026-12-15',
    '2026-11-16',
    '2026-11-15',
    '2026-10-17',
    '2026-10-16',
  ];
  const bands = ageing(
    dates.map((d) => sale(d, d, '1.25')),
    today,
  );
  assert.deepEqual(
    bands.map((b) => reminderTotal(b.rows)),
    ['₹2.50', '₹2.50', '₹1.25'],
  );
});
