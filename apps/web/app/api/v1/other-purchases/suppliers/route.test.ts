import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from './route';

test('entry lookup requires purchase create and selects only supplier IDs and names in stable pages', async (t) => {
  const env: NodeJS.Dict<string> = process.env;
  const settings = {
    NEXT_PUBLIC_SUPABASE_URL: 'https://suppliers.example.test',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  };
  for (const [key, value] of Object.entries(settings)) {
    const saved = env[key];
    t.after(() => {
      if (saved === undefined) delete env[key];
      else env[key] = saved;
    });
    env[key] = value;
  }
  const id = 'ed0cb711-b159-41cd-b0d9-087a1db7a521';
  const records = [{ id, name: 'QA supplier' }];
  const reads: URL[] = [];
  let permissions = ['purchases.read'];
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === '/auth/v1/user')
      return Response.json({ id, email: 'qa@example.test' });
    if (url.pathname === '/rest/v1/rpc/get_session_context')
      return Response.json({ displayName: 'QA', roles: [], permissions });
    if (url.pathname === '/rest/v1/suppliers') {
      reads.push(url);
      return Response.json(records);
    }
    throw Error('Unexpected request');
  });
  const get = (query: string) =>
    GET(
      new Request(
        'https://example.test/api/v1/other-purchases/suppliers?' + query,
        { headers: { Authorization: 'Bearer fixture' } },
      ),
    );
  assert.equal((await get('')).status, 403);
  permissions = ['purchases.create'];
  assert.equal((await get('perPage=101')).status, 400);
  assert.equal(reads.length, 0);
  const response = await get('page=2&perPage=100');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { data: { records } });
  assert.equal(reads.length, 1);
  const query = reads[0].searchParams;
  assert.equal(query.get('select'), 'id,name');
  assert.equal(query.get('order'), 'name.asc,id.asc');
  assert.equal(query.get('offset'), '100');
  assert.equal(query.get('limit'), '100');
});
