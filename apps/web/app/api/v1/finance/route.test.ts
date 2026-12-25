import assert from 'node:assert/strict';
import test from 'node:test';
import { GET, POST } from './route';
test('bearer requests need current permissions for statements, PDFs, payments and admin reviews', async (t) => {
  const env: NodeJS.Dict<string> = process.env;
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: 'https://mill.example.test',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    APP_ORIGIN: 'https://example.test',
  })) {
    const old = env[key];
    t.after(() => {
      if (old === undefined) delete env[key];
      else env[key] = old;
    });
    env[key] = value;
  }
  const id = 'b1000000-0000-4000-8000-000000000001';
  const day = '2026-12-25';
  let permissions = ['purchases.create', 'brokers.pay', 'admin.access'];
  const called: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input))
      .pathname;
    if (path === '/auth/v1/user')
      return Response.json({ id, email: 'test@example.test' });
    if (path.endsWith('/get_session_context'))
      return Response.json({ displayName: 'User', roles: [], permissions });
    called.push(path);
    if (path.endsWith('/broker_statement'))
      return Response.json({
        name: 'Test',
        current: '-20',
        opening: '0',
        closing: '-20',
        paid: '20',
        charged: '0',
        count: 1,
        entries: [
          {
            day,
            id,
            remarks: 'Advance',
            detail: 'Payment',
            balance: '-20',
            amount: '20',
            payment: true,
          },
        ],
      });
    if (path.endsWith('/pay_broker')) return Response.json(id);
    throw Error(path);
  });
  const url = 'https://example.test/api/v1/finance';
  const headers = {
    Authorization: 'Bearer synthetic',
    'Content-Type': 'application/json',
  };
  const statement = '?view=broker&id=' + id + '&from=' + day + '&to=' + day;
  const get = (query: string) => GET(new Request(url + query, { headers }));
  const pay = () =>
    POST(
      new Request(url, {
        headers,
        method: 'POST',
        body: JSON.stringify({
          action: 'pay',
          brokerId: id,
          paidOn: day,
          amount: '20',
          confirmedBalance: '0',
          remarks: 'Advance',
          submissionId: id,
        }),
      }),
    );
  assert.equal((await get(statement + '&pdf=yes')).status, 403);
  assert.equal(
    (await get('?view=review&kind=broker_payments&id=' + id)).status,
    403,
  );
  assert.equal((await pay()).status, 403);
  assert.equal(
    (await get('?view=receivables&from=' + day + '&to=' + day + '&pdf=yes'))
      .status,
    403,
  );
  assert.deepEqual(called, []);
  permissions = ['brokers.read', 'brokers.pay'];
  assert.equal((await pay()).status, 200);
  const statementResponse = await get(statement);
  assert.equal(statementResponse.status, 200);
  assert.equal(
    (await statementResponse.json()).data.statement.entries[0].remarks,
    'Advance',
  );
  permissions = ['brokers.manage'];
  assert.equal((await get(statement)).status, 403);
  assert.equal((await pay()).status, 403);
  assert.equal(called.length, 2);
});
