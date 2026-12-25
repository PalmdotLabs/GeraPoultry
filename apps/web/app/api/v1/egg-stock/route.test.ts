import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from './route';

test('inventory keeps movement setup separate, counts physical and sellable stock and rejects truncated balances', async (t) => {
  const env: NodeJS.Dict<string> = process.env;
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: 'https://inventory.example.test',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  })) {
    const old = env[key];
    t.after(() => {
      if (old === undefined) delete env[key];
      else env[key] = old;
    });
    env[key] = value;
  }
  const grade = '14522743-6135-4485-b22b-48646bfb07dc',
    facility = 'd0810811-b5c4-4acf-913b-a77272666569';
  let permissions = ['eggs.collection.read'],
    total = 2;
  const calls: string[] = [];
  const rows = (data: unknown[], count = data.length) =>
    Response.json(data, {
      headers: { 'content-range': '0-' + (data.length - 1) + '/' + count },
    });
  const row = {
    grade_id: grade,
    grade_name: 'Large',
    farm_good_count: '8',
    farm_dirty_count: '2',
    purchased_count: '3',
    stock_count: '13',
  };
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input))
      .pathname;
    if (path === '/auth/v1/user')
      return Response.json({ id: grade, email: 'qa@example.test' });
    if (path.endsWith('/get_session_context'))
      return Response.json({ displayName: 'QA', roles: [], permissions });
    calls.push(path);
    if (path.endsWith('/egg_grades'))
      return rows([{ id: grade, name: 'Large' }]);
    if (path.endsWith('/egg_stock_settings'))
      return Response.json({ include_dirty: true });
    if (path.endsWith('/cold_storage_locations'))
      return rows([{ id: facility, name: 'Retired', is_active: false }]);
    if (path.endsWith('/get_egg_stock_by_location'))
      return rows(
        [
          { ...row, location_id: null },
          { ...row, location_id: facility },
        ],
        total,
      );
    if (path.endsWith('/egg_storage_movements'))
      return Response.json([
        {
          id: grade,
          location_id: facility,
          grade_id: grade,
          direction: 'recover',
          moved_on: '2026-12-17',
          egg_count: 5,
          farm_count: 4,
          dirty_count: 1,
        },
      ]);
    throw Error('Unexpected request');
  });
  const get = (view: string) =>
    GET(
      new Request('https://example.test/api/v1/egg-stock?view=' + view, {
        headers: { Authorization: 'Bearer fixture' },
      }),
    );
  assert.equal((await get('stock')).status, 403);
  assert.equal((await get('setup')).status, 403);
  permissions = ['eggs.stock.move'];
  assert.equal((await get('stock')).status, 403);
  assert.deepEqual(calls, []);
  const setup = await get('setup');
  assert.equal(setup.status, 200);
  const { data } = await setup.json();
  assert.equal(data.stock, null);
  assert.equal(data.locations[0].active, false);
  assert.equal(calls.length, 3);
  permissions = ['eggs.stock.read'];
  const result = await get('stock');
  assert.equal(result.status, 200);
  assert.match(result.headers.get('Cache-Control') ?? '', /no-store/);
  const { stock } = (await result.json()).data;
  assert.deepEqual(stock.totals, { farm: '13', cold: '13', sellable: '11' });
  assert.deepEqual(
    stock.balances.map(
      (r: { physical: string; sellable: string; counted: string }) => [
        r.physical,
        r.sellable,
        r.counted,
      ],
    ),
    [
      ['13', '11', '13'],
      ['13', '0', '13'],
    ],
  );
  assert.equal(stock.recent[0].locationId, facility);
  total = 3;
  t.mock.method(console, 'error', () => {});
  assert.equal((await get('stock')).status, 500);
});
