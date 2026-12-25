import type { ApiClient } from '@poultry/api-client';
import {
  adminChangeSchema,
  brokerWriteSchema,
  type BrokerWrite,
  type PostingChange,
} from '@poultry/validation';
import type { SecureKeyValueStore } from '../auth/secure-session-storage';
import { isDefiniteRejection, withSubmissionTimeout } from './submission';

export type FinanceWrite = BrokerWrite | PostingChange;
export type PaymentDraft = { paidOn: string; amount: string; remarks: string };
export function financeRecovery(storage: SecureKeyValueStore) {
  const key = (owner: string) => 'finance.v1.' + owner;
  const draftKey = (owner: string, broker: string) =>
    'payment-draft.v1.' + owner + '.' + broker;
  let writes = Promise.resolve();
  function editDraft(
    owner: string,
    broker: string,
    draft: PaymentDraft | null,
  ) {
    const id = draftKey(owner, broker);
    const result = writes.then(() =>
      draft
        ? storage.setItemAsync(id, JSON.stringify(draft))
        : storage.deleteItemAsync(id),
    );
    writes = result.catch(() => {});
    return result;
  }
  async function readDraft(
    owner: string,
    broker: string,
  ): Promise<PaymentDraft | null> {
    await writes;
    const raw = await storage.getItemAsync(draftKey(owner, broker));
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (
      !draft ||
      [draft.paidOn, draft.amount, draft.remarks].some(
        (v) => typeof v !== 'string',
      )
    )
      throw Error('Unreadable payment draft.');
    return draft;
  }
  async function clear(owner: string) {
    const saved = await read(owner);
    if (saved?.action === 'pay') await editDraft(owner, saved.brokerId, null);
    await storage.deleteItemAsync(key(owner));
  }
  async function read(owner: string): Promise<FinanceWrite | null> {
    const raw = await storage.getItemAsync(key(owner));
    if (!raw) return null;
    const input = JSON.parse(raw);
    const data =
      input.action === 'posting'
        ? adminChangeSchema.parse(input)
        : brokerWriteSchema.parse(input);
    if (data.action === 'hens' || data.action === 'broker')
      throw Error('Unexpected stored entry');
    return data;
  }
  async function send(api: ApiClient, owner: string, input: FinanceWrite) {
    const previous = await read(owner);
    if (
      previous &&
      (!('submissionId' in input) ||
        !('submissionId' in previous) ||
        previous.submissionId !== input.submissionId)
    )
      throw Error('Check the pending entry first.');
    if (!previous && input.action !== 'broker')
      await storage.setItemAsync(key(owner), JSON.stringify(input));
    try {
      const id = await withSubmissionTimeout((signal) =>
        api.saveFinance(previous ?? input, { signal }),
      );
      if (input.action !== 'broker') await clear(owner);
      return id;
    } catch (e) {
      if (!previous && isDefiniteRejection(e))
        await storage.deleteItemAsync(key(owner));
      throw e;
    }
  }
  return {
    read,
    send,
    clear,
    readDraft,
    editDraft,
  };
}
