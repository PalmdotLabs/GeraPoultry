import type { SecureKeyValueStore } from '../auth/secure-session-storage';
import {
  emptyEntry,
  parseOperation,
  type Draft,
  type Entry,
  type OperationRequest,
} from './operations';
import { isDefiniteRejection } from './submission';
export class CheckpointError extends Error {}
export type SavedEntry = { draft: Draft } & (
  | { status: 'Draft' | 'Failed' }
  | { status: 'Unconfirmed'; request: OperationRequest; summary: string }
);

export function operationRecovery(store: SecureKeyValueStore) {
  let tail = Promise.resolve();
  function queue<T>(work: () => Promise<T>) {
    const result = tail.then(work);
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  const key = (owner: string, view: Entry) =>
    'operations.v1.' + owner + '.' + view;
  async function read(owner: string, view: Entry): Promise<SavedEntry | null> {
    const raw = await store.getItemAsync(key(owner, view));
    if (raw === null) return null;
    const v = JSON.parse(raw);
    if (v?.draft && typeof v.draft === 'object' && !('priceMode' in v.draft)) {
      Object.assign(v.draft, {
        priceMode: 'total',
        priceSource: 'total',
        broker: 'direct',
        brokerageMethod: 'fixed',
        brokerageValue: '',
      });
    }
    // Older drafts have a single price. Require a packaging choice before posting them.
    if (v?.draft && typeof v.draft === 'object' && !('packaging' in v.draft)) {
      Object.assign(v.draft, { packaging: '', paperPrice: '', loosePrice: '' });
    }
    if (
      v?.owner !== owner ||
      v.view !== view ||
      !v.draft ||
      Object.keys(emptyEntry()).some((f) => typeof v.draft[f] !== 'string')
    )
      throw Error('Unreadable draft');
    if (v.status === 'Draft' || v.status === 'Failed')
      return { status: v.status, draft: v.draft };
    const request = parseOperation(view, v.request);
    if (v.status !== 'Unconfirmed' || !request || typeof v.summary !== 'string')
      throw Error('Unreadable checkpoint');
    return { status: v.status, draft: v.draft, request, summary: v.summary };
  }
  const write = (owner: string, view: Entry, entry: SavedEntry) =>
    store.setItemAsync(
      key(owner, view),
      JSON.stringify({ ...entry, owner, view }),
    );
  function edit(owner: string, view: Entry, draft: Draft | null) {
    return queue(async () => {
      if ((await read(owner, view))?.status === 'Unconfirmed')
        throw Error('Check pending entry');
      if (!draft) return store.deleteItemAsync(key(owner, view));
      return write(owner, view, { draft, status: 'Draft' });
    });
  }
  return {
    read: (owner: string, view: Entry) => queue(() => read(owner, view)),
    edit,
    async submit(
      owner: string,
      view: Entry,
      entry: Extract<SavedEntry, { status: 'Unconfirmed' }>,
      post: (request: OperationRequest) => Promise<{ id: string }>,
    ) {
      let retry = false;
      const request = await queue(async () => {
        const saved = await read(owner, view);
        if (saved?.status === 'Unconfirmed') {
          if (saved.request.submissionId !== entry.request.submissionId)
            throw Error('Another submission is pending.');
          retry = true;
          return saved.request;
        }
        const checked = parseOperation(view, entry.request);
        if (!checked) throw Error('Invalid request');
        await write(owner, view, entry);
        return checked;
      }).catch(() => {
        throw new CheckpointError(
          'Could not protect this entry. Reopen it before submitting.',
        );
      });
      // Never clear an uncertain write on the basis of a later rejection.
      let receipt;
      try {
        receipt = await post(request);
      } catch (error) {
        if (!retry && isDefiniteRejection(error))
          await queue(() =>
            write(owner, view, { status: 'Failed', draft: entry.draft }),
          );
        throw error;
      }
      await queue(async () => {
        const stored = await read(owner, view);
        if (
          stored?.status !== 'Unconfirmed' ||
          stored.request.submissionId !== request.submissionId
        )
          throw Error('Submission changed');
        await store.deleteItemAsync(key(owner, view));
      });
      return receipt;
    },
  };
}
