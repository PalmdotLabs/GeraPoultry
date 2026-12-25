import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { createApiClient, ApiClientError } from '@poultry/api-client';
import { collectionFlocksForShed } from '@poultry/validation';
import { GET } from './route';

test('collection lookup checks access, reads the latest stage and returns only live layer placements', async (t) => {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      return next(
        specifier === 'server-only'
          ? 'next/dist/compiled/server-only/empty.js'
          : specifier,
        context,
      );
    },
  });
  const { POST } = await import('../route');
  hooks.deregister();
  const origin = 'https://farm.example.test';
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: 'https://collection.example.test',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    APP_ORIGIN: origin,
  })) {
    const old = process.env[key];
    t.after(() => {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    });
    process.env[key] = value;
  }
  const shedId = crypto.randomUUID();
  const empty = crypto.randomUUID();
  const id = crypto.randomUUID();
  const permissions = ['eggs.collection.create'];
  const calls: URLSearchParams[] = [];
  const placements = [
    { shedId, liveBirdCount: 1 },
    { shedId: empty, liveBirdCount: 0 },
  ];
  const rows = [
    'Chicks',
    'Growers',
    null,
    'Pre-layers',
    'Layers',
    'Layers',
  ].map((stage, index) => ({
    id: index === 4 ? id : crypto.randomUUID(),
    batchCode: index === 4 ? 'GROW-01' : 'TEST-' + index,
    stages: stage ? [{ stage }] : [],
    placements: index === 5 ? [placements[1]] : placements,
  }));
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const { pathname, searchParams } = new URL(
      input instanceof Request ? input.url : String(input),
    );
    if (pathname === '/auth/v1/user')
      return Response.json({ id, email: 'qa@example.test' });
    if (pathname.endsWith('/get_session_context'))
      return Response.json({ displayName: 'QA', roles: [], permissions });
    if (pathname.endsWith('/flocks')) {
      calls.push(searchParams);
      const start = Number(searchParams.get('offset'));
      return Response.json(rows.slice(start, start + 3), {
        headers: {
          'content-range': start + '-' + (start + 2) + '/' + rows.length,
        },
      });
    }
    if (pathname.endsWith('/record_egg_collection'))
      return Response.json(
        { code: '22023', message: 'Ineligible egg collection flock.' },
        { status: 400 },
      );
    throw Error('Unexpected request');
  });
  const client = createApiClient({
    fetch: async (input, init) => {
      const req = new Request(new URL(String(input), origin), init);
      req.headers.set('Authorization', 'Bearer fixture');
      if (req.method === 'POST') return POST(req);
      assert.equal(new URL(req.url).pathname, '/api/v1/egg-collections/flocks');
      return GET(req);
    },
  });
  await assert.rejects(
    client.listCollectionFlocks(),
    (e) => e instanceof ApiClientError && e.status === 403,
  );
  assert.equal(calls.length, 0);
  permissions.push('flocks.read');
  const result = await client.listCollectionFlocks();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].get('stages.order'), 'recorded_at.desc,id.desc');
  assert.equal(calls[0].get('stages.limit'), '1');
  assert.equal(calls[0].has('stages.stage'), false);
  assert.equal(calls[0].get('placements.live_bird_count'), 'gt.0');
  assert.deepEqual(collectionFlocksForShed(result, shedId).choices, [
    { id, batchCode: 'GROW-01', shedIds: [shedId] },
  ]);
  assert.equal(collectionFlocksForShed(result, empty).noLayers, true);
  const zero = { trays: 0, looseEggs: 0 };
  await assert.rejects(
    client.recordEggCollection({
      collectionDate: '2026-12-18',
      shedId,
      flockId: id,
      shift: 'Morning',
      gradeId: crypto.randomUUID(),
      good: { trays: 1, looseEggs: 2 },
      cracked: zero,
      dirty: zero,
      submissionId: crypto.randomUUID(),
    }),
    (e) =>
      e instanceof ApiClientError &&
      e.status === 400 &&
      e.issues[0]?.path[0] === 'flockId' &&
      e.message.includes('Shed only'),
  );
});
