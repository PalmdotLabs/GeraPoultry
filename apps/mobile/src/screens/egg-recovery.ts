import type { ApiClient } from '@poultry/api-client';
import {
  recordEggCollectionRequestSchema,
  type RecordEggCollectionRequest,
} from '@poultry/validation';
import type { SecureKeyValueStore } from '../auth/secure-session-storage';
import { isDefiniteRejection, withSubmissionTimeout } from '../farm/submission';
import { eggQualities, type EggCollectionDraft } from './egg-collection-draft';

type Recovery =
  | { status: 'Draft' | 'Failed'; draft: EggCollectionDraft }
  | { status: 'Unconfirmed'; request: RecordEggCollectionRequest };

function decode(raw: string, owner: string): Recovery & { updated: number } {
  const data = JSON.parse(raw);
  if (data?.owner !== owner || !Number.isSafeInteger(data.updated))
    throw new Error('Invalid collection owner or time.');
  const updated = data.updated;
  if (data.status === 'Unconfirmed') {
    return {
      status: data.status,
      updated,
      request: recordEggCollectionRequestSchema.parse(data.request),
    };
  }
  const d = data.draft;
  if (
    (data.status !== 'Draft' && data.status !== 'Failed') ||
    !d ||
    ![d.collectionDate, d.shedId, d.gradeId, d.flockId, d.shift].every(
      (v) => typeof v === 'string',
    ) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(d.collectionDate) ||
    !Number.isFinite(Date.parse(d.collectionDate)) ||
    !eggQualities.every(
      ({ key }) =>
        typeof d.quantities?.[key]?.trays === 'string' &&
        typeof d.quantities?.[key]?.looseEggs === 'string',
    )
  )
    throw new Error('Invalid collection draft.');
  return { status: data.status, updated, draft: d };
}

// One small encrypted item per employee. Serialize edits, submission checkpoints
// and reads across screen remounts. Never turn unreadable data into a blank form.
export function createEggRecovery(storage: SecureKeyValueStore) {
  let tail = Promise.resolve();
  function queue<T>(operation: () => Promise<T>) {
    const result = tail.then(operation);
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  const key = (owner: string) => 'egg-collection.v1.' + owner;
  const load = async (owner: string) => {
    const raw = await storage.getItemAsync(key(owner));
    return raw === null ? null : decode(raw, owner);
  };
  const write = (owner: string, value: Recovery) =>
    storage.setItemAsync(
      key(owner),
      JSON.stringify({ ...value, owner, updated: Date.now() }),
    );

  const requireEditable = async (owner: string) => {
    if ((await load(owner))?.status === 'Unconfirmed')
      throw new Error('Review the pending submission first.');
  };

  return {
    read: (owner: string) => queue(() => load(owner)),
    save: (owner: string, draft: EggCollectionDraft) =>
      queue(async () => {
        await requireEditable(owner);
        await write(owner, { status: 'Draft', draft });
      }),
    clear: (owner: string, confirmedSubmissionId?: string) =>
      queue(async () => {
        const current = await load(owner);
        if (
          current?.status === 'Unconfirmed'
            ? current.request.submissionId !== confirmedSubmissionId
            : !!confirmedSubmissionId
        )
          throw new Error('Collection changed.');
        await storage.deleteItemAsync(key(owner));
      }),
    async submit(
      owner: string,
      draft: EggCollectionDraft,
      request: RecordEggCollectionRequest,
      retry: boolean,
      api: Pick<ApiClient, 'recordEggCollection'>,
      active: () => boolean,
    ) {
      // Keep the exact normalized payload before issuing any network request.
      try {
        request = await queue(async () => {
          const current = await load(owner);
          if (current?.status === 'Unconfirmed') {
            if (!retry || current.request.submissionId !== request.submissionId)
              throw new Error('Review pending collection.');
            return current.request;
          } else if (retry) throw new Error('Reload the saved collection.');
          else await write(owner, { status: 'Unconfirmed', request });
          return request;
        });
      } catch {
        return { kind: 'storageError' } as const;
      }
      if (!active()) return { kind: 'unconfirmed' } as const;
      let result;
      try {
        result = await withSubmissionTimeout((signal) =>
          api.recordEggCollection(request, { signal }),
        );
      } catch (error) {
        if (!isDefiniteRejection(error))
          return { kind: 'unconfirmed' } as const;
        if (!retry && active()) {
          try {
            await queue(() => write(owner, { status: 'Failed', draft }));
          } catch {
            return { kind: 'unconfirmed' } as const;
          }
        }
        return { kind: 'rejected', error } as const;
      }
      // Never erase a newer draft from a later session.
      if (active()) {
        try {
          await queue(async () => {
            const current = await load(owner);
            if (
              current?.status === 'Unconfirmed' &&
              current.request.submissionId === request.submissionId
            )
              await storage.deleteItemAsync(key(owner));
          });
        } catch {
          return { kind: 'saved', id: result.id, cleanupFailed: true } as const;
        }
      }
      return { kind: 'saved', id: result.id, cleanupFailed: false } as const;
    },
  };
}
