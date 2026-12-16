import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@poultry/types';
import { readPurchases, readExpenseRange } from './register';
function client(respond: (url: URL) => Response) {
  return createClient<Database>('http://localhost:54321', 'test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (url) => respond(new URL(String(url))) },
  });
}
const day = '2026-12-16';
function entry(n: number) {
  return {
    record_id: '2633478f-745d-41d2-8a4f-' + String(n).padStart(12, '0'),
    record_type: n === 0 ? 'expense' : 'ingredient',
    category_key: 'ingredient',
    category_name: 'Ingredient',
    entry_date: day,
    description: 'Maize',
    supplier: 'Farm supply',
    quantity: '5 kg',
    amount: '25',
    payment_method: null,
    remarks: null,
  };
}
function page(entries: ReturnType<typeof entry>[], count: number) {
  return Response.json({
    entries,
    entry_count: String(count),
    total_amount: String(25 * count),
    categories: [],
  });
}
test('purchase search spans report pages and excludes operating expenses', async () => {
  let request = 0;
  const db = client(() =>
    ++request === 1
      ? page(
          Array.from({ length: 50 }, (_, i) => entry(i)),
          51,
        )
      : page([entry(50)], 51),
  );
  const rows = await readPurchases(db, day, day, '');
  assert.equal(rows?.length, 50);
  assert.equal(rows?.at(-1)?.record_id, entry(50).record_id);
});
test('incomplete and repeated register rows fail closed', async () => {
  for (const data of [[entry(1)], [entry(1), entry(1)]]) {
    assert.equal(
      await readPurchases(
        client(() => page(data, 2)),
        day,
        day,
        '',
      ),
      null,
    );
  }
});
test('expense method filtering follows pagination and preserves date range', async () => {
  const db = client((url) => {
    assert.deepEqual(url.searchParams.getAll('expense_date'), [
      'gte.' + day,
      'lte.' + day,
    ]);
    const n = Number(url.searchParams.get('offset'));
    return Response.json(
      [
        {
          id: entry(n).record_id,
          amount: '5',
          category: 'Repair',
          payment_method: n ? 'UPI' : 'Cash',
        },
      ],
      { headers: { 'Content-Range': n + '-' + n + '/2' } },
    );
  });
  const rows = await readExpenseRange(db, day, day, 'upi');
  assert.equal(rows?.length, 1);
  assert.equal(rows?.[0].payment_method, 'UPI');
});
