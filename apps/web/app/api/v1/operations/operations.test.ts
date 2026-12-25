import assert from 'node:assert/strict';
import test from 'node:test';
import { GET as operation } from './[view]/route';
import { GET as preview } from '../feed-production/preview/route';

test('operational reads keep purchases, formulas, estimates, sale suggestions and balances isolated', async (t) => {
  const env: NodeJS.Dict<string> = process.env;
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: 'https://mill.example.test',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  })) {
    const old = env[key];
    t.after(() => {
      if (old === undefined) delete env[key];
      else env[key] = old;
    });
    env[key] = value;
  }
  const id = '14522743-6135-4485-b22b-48646bfb07dc',
    version = 'd0810811-b5c4-4acf-913b-a77272666569';
  let permissions = ['purchases.create'];
  const calls: string[] = [];
  const rows = (data: unknown[]) =>
    Response.json(data, {
      headers: {
        'content-range': '0-' + (data.length - 1) + '/' + data.length,
      },
    });
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input))
      .pathname;
    if (path === '/auth/v1/user')
      return Response.json({ id, email: 'qa@example.test' });
    if (path.endsWith('/get_session_context'))
      return Response.json({ displayName: 'QA', roles: [], permissions });
    const table = path.split('/').pop()!;
    calls.push(table);
    switch (table) {
      case 'brokers':
      case 'customers':
      case 'feed_ingredients':
        return rows([{ id, name: 'QA' }]);
      case 'feed_formula_history':
        return Response.json([
          {
            basis_kg: '100',
            composition: [
              { ingredientId: id, ingredientName: 'Maize', quantityKg: '100' },
            ],
          },
        ]);
      case 'feed_ingredient_stock':
        return rows([
          {
            id,
            quantity_kg: '150.1259',
            low_stock: false,
            low_stock_kg: '20',
            name: 'Maize',
          },
        ]);
      case 'estimate_feed_cost':
        return Response.json([{ cost_per_kg: '32.00', total_cost: '1280.00' }]);
      case 'get_egg_saleable_stock':
        return rows([
          { grade_id: id, grade_name: 'Large', available_eggs: '32' },
        ]);
      case 'egg_sale_history':
        return rows([
          {
            customer_name: 'QA',
            grade_name: 'Large',
            unit_price: '5.25',
            sold_on: '2026-12-10',
          },
        ]);
      case 'get_customer_open_sales':
      case 'get_feed_open_sales':
        return rows([
          {
            id,
            customer_name: 'QA',
            due_on: '2026-01-01',
            sold_on: '2025-12-15',
            payment_terms: 'Custom',
            total_amount: '168.00',
            paid_amount: '68.00',
            outstanding: '100.00',
            overdue: true,
          },
        ]);
      case 'get_customer_receivable_totals':
        return rows([
          {
            customer_id: version,
            customer_name: 'QA',
            outstanding: '100.00',
            overdue_amount: '100.00',
          },
        ]);
      case 'ingredient_purchase_history':
        return Response.json([]);
      default:
        throw Error('Unexpected table: ' + table);
    }
  });
  const req = (path: string) =>
    new Request('https://example.test/api/v1/' + path, {
      headers: { Authorization: 'Bearer fixture' },
    });
  const read = (view: string) =>
    operation(req('operations/' + view), { params: Promise.resolve({ view }) });
  const check = (kg: string) =>
    preview(
      req(
        'feed-production/preview?formulaVersionId=' +
          version +
          '&producedKg=' +
          kg,
      ),
    );
  for (const view of [
    'ingredients',
    'production',
    'eggSale',
    'eggPurchase',
    'receivables',
    'expenses',
    'payment',
    'tray',
    'trays',
  ])
    assert.equal((await read(view)).status, 403);
  assert.equal((await check('40')).status, 403);
  assert.equal(calls.length, 0);
  assert.equal((await read('ingredient')).status, 200);
  permissions = ['feed.production.create'];
  const basic = await check('40');
  assert.equal(basic.status, 200);
  const recipe = (await basic.json()).data;
  assert.equal(recipe.rows[0].requiredKg, '40');
  assert.equal(recipe.rows[0].availableKg, undefined);
  assert.equal(recipe.estimate, null);
  assert.ok(!calls.includes('feed_ingredient_stock'));
  permissions.push('purchases.read', 'feed.production.read');
  const shortage = (await (await check('160')).json()).data;
  assert.equal(shortage.rows[0].shortageKg, '9.8741');
  assert.equal(shortage.capacityKg, '150.125');
  assert.equal((await (await check('40')).json()).data.estimate, null);
  assert.ok(!calls.includes('estimate_feed_cost'));
  permissions.push('admin.access');
  assert.equal(
    (await (await check('40')).json()).data.estimate.total_cost,
    '1280.00',
  );
  assert.equal((await check('0')).status, 400);
  permissions = ['eggs.sales.create'];
  assert.equal((await (await read('eggSale')).json()).data.prices.length, 0);
  assert.ok(!calls.includes('egg_sale_history'));
  permissions.push('eggs.sales.read');
  assert.equal(
    (await (await read('eggSale')).json()).data.prices[0].price,
    '5.25',
  );
  permissions = ['payments.create'];
  assert.equal((await (await read('payment')).json()).data.items.length, 1);
  assert.equal((await read('receivables')).status, 403);
  permissions = ['receivables.read'];
  const balances = (await (await read('receivables')).json()).data.records;
  assert.equal(balances.length, 2);
  assert.match(balances[1].title, /feed.*100.00/);
  assert.equal(balances[1].alert, true);
});
