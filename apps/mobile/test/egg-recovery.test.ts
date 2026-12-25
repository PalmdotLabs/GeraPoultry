import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiClientError, createApiClient } from '@poultry/api-client';
import type { SecureKeyValueStore } from '../src/auth/secure-session-storage';
import { createEggRecovery } from '../src/screens/egg-recovery';
import {
  chooseCollectionShed,
  newCollectionDraft,
  nextGradeDraft,
  parseEggCollectionDraft,
  draftEggTotal,
} from '../src/screens/egg-collection-draft';
import { collectionFlocksForShed } from '@poultry/validation';
import { isDefiniteRejection } from '../src/farm/submission';

const draft = {
  ...newCollectionDraft(),
  shift: 'Morning',
  shedId: '13fe9ebc-a704-460d-8675-a55bac39db7f',
  gradeId: '74f95aac-a6db-4c14-8da4-f94522d48bc2',
  flockId: 'shed',
};
draft.quantities.good = { trays: '1', looseEggs: '3' };
const request = parseEggCollectionDraft(
  draft,
  '3ba857b4-70c5-4e07-b020-7780afc74902',
).data!;
const active = () => true;
function fixture() {
  const rows = new Map<string, string>();
  const storage: SecureKeyValueStore = {
    async getItemAsync(key) {
      return rows.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      rows.set(key, value);
    },
    async deleteItemAsync(key) {
      rows.delete(key);
    },
  };
  return { storage, rows, recovery: createEggRecovery(storage) };
}
const denied = {
  async recordEggCollection() {
    throw new ApiClientError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Denied',
    });
  },
};

test('another grade preserves the explicit shed-only choice, date and shift and resets all quantities', () => {
  assert.equal(request.flockId, null);
  const next = nextGradeDraft(draft);
  assert.equal(next.collectionDate, draft.collectionDate);
  assert.equal(next.shedId, draft.shedId);
  assert.equal(next.flockId, 'shed');
  assert.equal(next.gradeId, '');
  assert.equal(next.shift, draft.shift);
  assert.equal(draftEggTotal(next), 0);
  assert.equal(draftEggTotal(draft), 33);
  assert.equal(nextGradeDraft({ ...draft, flockId: 'flock' }).flockId, 'flock');
});

test('edits survive restart in order, are private to one account and can be discarded', async () => {
  const { storage, recovery } = fixture();
  await Promise.all([
    recovery.save('a', newCollectionDraft()),
    recovery.save('a', draft),
  ]);
  const restarted = createEggRecovery(storage);
  assert.equal(await restarted.read('b'), null);
  const entry = await restarted.read('a');
  assert.equal(entry?.status, 'Draft');
  assert.deepEqual(entry.draft, draft);
  await restarted.clear('a');
  assert.equal(await restarted.read('a'), null);
});

test('lost response, restart, denial and explicit retry use exactly one posting ID and one receipt', async () => {
  const { storage, recovery } = fixture();
  const sent: string[] = [];
  const api = createApiClient({
    getAccessToken: async () => 'test',
    fetch: async (_url, options) => {
      sent.push(String(options?.body));
      if (sent.length === 1) throw new Error('response lost');
      return Response.json({ data: { id: request.submissionId } });
    },
  });
  const first = await recovery.submit('a', draft, request, false, api, active);
  assert.equal(first.kind, 'unconfirmed');
  const restarted = createEggRecovery(storage);
  const entry = await restarted.read('a');
  assert.equal(entry?.status, 'Unconfirmed');
  assert.deepEqual(entry.request, request);
  await assert.rejects(restarted.save('a', newCollectionDraft()));
  await assert.rejects(restarted.clear('a'));
  assert.equal(
    (await restarted.submit('a', draft, request, false, api, active)).kind,
    'storageError',
  );
  assert.equal(
    (await restarted.submit('a', draft, entry.request, true, denied, active))
      .kind,
    'rejected',
  );
  assert.equal((await restarted.read('a'))?.status, 'Unconfirmed');
  assert.equal(sent.length, 1);
  const saved = await restarted.submit(
    'a',
    draft,
    entry.request,
    true,
    api,
    active,
  );
  assert.deepEqual(saved, {
    kind: 'saved',
    id: request.submissionId,
    cleanupFailed: false,
  });
  assert.equal(sent.length, 2);
  assert.deepEqual(JSON.parse(sent[0]), JSON.parse(sent[1]));
  assert.equal(await restarted.read('a'), null);
});

test('storage failure, unreadable data or leaving during checkpoint never triggers network submission', async () => {
  const { storage, recovery, rows } = fixture();
  let calls = 0;
  const api = {
    async recordEggCollection() {
      calls++;
      return { id: 'unused' };
    },
  };
  assert.equal(
    (await recovery.submit('a', draft, request, false, api, () => false)).kind,
    'unconfirmed',
  );
  const [key] = rows.keys();
  rows.set(key, 'invalid');
  await assert.rejects(recovery.read('a'));
  assert.equal(
    (await recovery.submit('a', draft, request, false, api, active)).kind,
    'storageError',
  );
  storage.setItemAsync = async () => {
    throw new Error('device full');
  };
  assert.equal(
    (await recovery.submit('b', draft, request, false, api, active)).kind,
    'storageError',
  );
  assert.equal(calls, 0);
});

test('a definitive rejection keeps an editable failed draft, cleanup failure preserves the receipt', async () => {
  const { storage, recovery } = fixture();
  await recovery.submit('a', draft, request, false, denied, active);
  assert.equal((await recovery.read('a'))?.status, 'Failed');
  await recovery.save('a', draft);
  const remove = storage.deleteItemAsync;
  storage.deleteItemAsync = async () => {
    throw new Error('locked');
  };
  const result = await recovery.submit(
    'a',
    draft,
    request,
    false,
    {
      async recordEggCollection() {
        return { id: 'receipt' };
      },
    },
    active,
  );
  assert.deepEqual(result, {
    kind: 'saved',
    id: 'receipt',
    cleanupFailed: true,
  });
  storage.deleteItemAsync = remove;
  await recovery.clear('a', request.submissionId);
  assert.equal(await recovery.read('a'), null);
});

test('timeouts, broken responses and network failures keep the same request across workflows', () => {
  for (const status of [null, 408, 500, 503])
    assert.equal(
      isDefiniteRejection(
        new ApiClientError({
          status,
          code: 'NETWORK_ERROR',
          message: 'unknown',
        }),
      ),
      false,
    );
  assert.equal(
    isDefiniteRejection(
      new ApiClientError({
        status: 200,
        code: 'INVALID_RESPONSE',
        message: 'unknown',
      }),
    ),
    false,
  );
  assert.equal(isDefiniteRejection(new Error()), false);
  assert.equal(
    isDefiniteRejection(
      new ApiClientError({
        status: 409,
        code: 'CONFLICT',
        message: 'conflict',
      }),
    ),
    true,
  );
});

test('two simultaneous new submissions cannot replace an in-flight collection', async () => {
  const { recovery } = fixture();
  const ids: string[] = [];
  const api = {
    async recordEggCollection(input: typeof request) {
      ids.push(input.submissionId);
      throw new Error('Reply lost');
    },
  };
  const second = {
    ...request,
    submissionId: '4ba857b4-70c5-4e07-b020-7780afc74903',
  };
  const results = await Promise.all(
    [request, second].map((input) =>
      recovery.submit('owner', draft, input, false, api, active),
    ),
  );
  assert.deepEqual(
    results.map((result) => result.kind),
    ['unconfirmed', 'storageError'],
  );
  assert.deepEqual(ids, [request.submissionId]);
  const entry = await recovery.read('owner');
  assert.equal(entry?.status, 'Unconfirmed');
  assert.deepEqual(entry.request, request);
});

test('a restored collection keeps its counts when a flock is no longer eligible', async () => {
  const { recovery } = fixture();
  const flockId = crypto.randomUUID();
  const linked = { ...draft, flockId };
  await recovery.save('employee', linked);
  const restored = await recovery.read('employee');
  assert.ok(restored?.status === 'Draft');
  const { shedId } = restored.draft;
  const otherShed = crypto.randomUUID();
  const flocks = [{ id: flockId, batchCode: 'GROW-01', shedIds: [otherShed] }];
  assert.equal(collectionFlocksForShed(null, shedId).noLayers, false);
  assert.equal(collectionFlocksForShed([], '').noLayers, false);
  assert.deepEqual(
    collectionFlocksForShed(flocks, shedId, restored.draft.flockId),
    { choices: [], noLayers: true, unavailableFlock: true },
  );
  assert.equal(
    collectionFlocksForShed(flocks, otherShed, flockId).unavailableFlock,
    false,
  );
  assert.equal(chooseCollectionShed(restored.draft, otherShed).flockId, '');
  const shedOnly = { ...restored.draft, flockId: 'shed' };
  assert.equal(
    collectionFlocksForShed(flocks, shedId, shedOnly.flockId).unavailableFlock,
    false,
  );
  assert.equal(
    parseEggCollectionDraft(shedOnly, crypto.randomUUID()).data?.flockId,
    null,
  );
  assert.equal(draftEggTotal(shedOnly), 33);
});
