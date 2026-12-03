import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiClientError, createApiClient } from '@poultry/api-client';
import { prepareFeedProduction } from '../src/farm/feed-production';

const draft = {
  formulaVersionId: 'abe5310e-5b21-4b5c-b0ed-0aa9343bf245',
  producedOn: '2026-12-03',
  producedKg: '40.125',
};
const originalId = '02864c94-a98a-4330-88cf-89727fc5c091';
const nextId = '3cd0a668-176f-42c9-9a21-4af3dd3c2482';

test('feed production validates form fields using the shared schema', () => {
  const parsed = prepareFeedProduction(
    { formulaVersionId: '', producedOn: '2026-02-30', producedKg: '0.00' },
    null,
    () => originalId,
  );
  assert.equal(parsed.success, false);
  assert.deepEqual(
    parsed.error?.issues.map(({ path }) => path),
    [['formulaVersionId'], ['producedOn'], ['producedKg']],
  );
});

test('feed production can replay the exact request after losing the response', async () => {
  const batchId = '279c391b-3470-4278-9766-843c1d445712';
  const bodies: unknown[] = [];
  const apiClient = createApiClient({
    fetch: async (url, init) => {
      assert.equal(url, '/api/v1/feed-production');
      assert.equal(init?.method, 'POST');
      bodies.push(JSON.parse(String(init?.body)));
      if (bodies.length === 1) throw new TypeError('Connection lost');
      return Response.json({ data: { id: batchId } }, { status: 201 });
    },
  });
  const original = prepareFeedProduction(draft, null, () => originalId);
  assert.ok(original.success);
  await assert.rejects(apiClient.recordFeedProduction(original.data), {
    name: 'ApiClientError',
    code: 'NETWORK_ERROR',
  } satisfies Partial<ApiClientError>);

  const replay = prepareFeedProduction(draft, original.data, () => nextId);
  assert.ok(replay.success);
  assert.deepEqual(await apiClient.recordFeedProduction(replay.data), {
    id: batchId,
  });
  assert.deepEqual(bodies, [original.data, original.data]);

  const changed = prepareFeedProduction(
    { ...draft, producedKg: '41' },
    original.data,
    () => nextId,
  );
  assert.ok(changed.success);
  assert.equal(changed.data.submissionId, nextId);
});
