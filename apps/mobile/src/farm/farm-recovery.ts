import type { ApiClient } from '@poultry/api-client';
import { CheckpointError } from './operation-recovery';
import {
  editableFarmSchema,
  type EditableFarm,
  createFlockRequestSchema,
  eggStockRequestSchema,
  feedDistributionRequestSchema,
  feedProductionRequestSchema,
  flockHealthRequestSchema,
  otherPurchasesRequestSchema,
  recordFlockMortalityRequestSchema,
  recordFlockMovementRequestSchema,
} from '@poultry/validation';
import type { SecureKeyValueStore } from '../auth/secure-session-storage';
import { isDefiniteRejection } from './submission';

const titles = {
  batch: 'Feed batch',
  movement: 'Feed transfer',
  returnFeed: 'Feed return',
  storage: 'Egg movement',
  arrival: 'Flock arrival',
  mortality: 'Bird loss',
  transfer: 'Bird movement',
  stage: 'Flock stage',
  vaccination: 'Vaccination',
  chicks: 'Chick purchase',
};
export type FarmKind = keyof typeof titles;
export const farmKinds = Object.keys(titles) as FarmKind[];
export function farmTitle(kind: FarmKind) {
  return titles[kind];
}
function decode(kind: FarmKind, input: unknown, flockId?: string) {
  switch (kind) {
    case 'batch':
      return { kind, input: feedProductionRequestSchema.parse(input) };
    case 'arrival':
      return { kind, input: createFlockRequestSchema.parse(input) };
    case 'returnFeed':
    case 'movement': {
      const r = feedDistributionRequestSchema.parse(input);
      if (
        r.action === 'movement' &&
        (kind === 'returnFeed') === (r.direction === 'return')
      )
        return { kind, input: r };
      break;
    }
    case 'storage': {
      const r = eggStockRequestSchema.parse(input);
      if (r.action === 'storage') return { kind, input: r };
      break;
    }
    case 'chicks': {
      const r = otherPurchasesRequestSchema.parse(input);
      if (r.action === 'chickPurchase') return { kind, input: r };
      break;
    }
    case 'vaccination':
    case 'stage': {
      const r = flockHealthRequestSchema.parse(input);
      if (r.action === kind) return { kind, input: r };
      break;
    }
    case 'transfer':
    case 'mortality': {
      if (
        !flockId ||
        !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(flockId)
      )
        break;
      if (kind === 'transfer')
        return {
          kind,
          flockId,
          input: recordFlockMovementRequestSchema.parse(input),
        };
      return {
        kind,
        flockId,
        input: recordFlockMortalityRequestSchema.parse(input),
      };
    }
  }
  throw Error('Invalid protected farm entry');
}
export type FarmJob = ReturnType<typeof decode>;

export function mayResume(job: FarmJob | EditableFarm, permissions: string[]) {
  const can = (code: string) => permissions.includes(code);
  switch (job.kind) {
    case 'batch':
      return can('feed.production.create');
    case 'returnFeed':
    case 'movement':
      return can('feed.distribution.create');
    case 'storage':
      return can('eggs.stock.move');
    case 'arrival':
      return (
        can('flocks.create') &&
        can('farm.setup.read') &&
        (!('draft' in job ? job.draft.stage : job.input.initialStage) ||
          can('flocks.stage.create')) &&
        (!('draft' in job ? job.draft.purchase : job.input.purchase) ||
          can('purchases.create'))
      );
    case 'chicks':
      return can('flocks.read') && can('purchases.create');
    case 'stage':
      return can('flocks.read') && can('flocks.stage.create');
    case 'vaccination':
      return (
        can('flocks.read') &&
        can('flocks.vaccination.create') &&
        (!('shedId' in job.input && job.input.shedId) || can('farm.setup.read'))
      );
    case 'transfer':
      return (
        can('flocks.read') &&
        can('farm.setup.read') &&
        can('flocks.movement.create')
      );
    case 'mortality':
      return can('flocks.read') && can('flocks.mortality.create');
  }
}

async function send(api: ApiClient, job: FarmJob, signal?: AbortSignal) {
  switch (job.kind) {
    case 'batch':
      return api.recordFeedProduction(job.input, { signal });
    case 'returnFeed':
    case 'movement':
      return api.recordFeedDistribution(job.input, { signal });
    case 'storage': {
      const result = await api.recordEggStock(job.input, { signal });
      if (!('id' in result)) throw Error('Missing receipt');
      return result;
    }
    case 'arrival':
      return api.createFlock(job.input, { signal });
    case 'transfer':
      return api.recordFlockMovement(job.flockId, job.input, { signal });
    case 'mortality':
      return api.recordFlockMortality(job.flockId, job.input, { signal });
    case 'chicks':
      return api.recordOtherPurchase(job.input, { signal });
    case 'stage':
    case 'vaccination':
      return api.recordFlockHealth(job.input, { signal });
  }
}

export function farmRecovery(store: SecureKeyValueStore) {
  const key = (owner: string, kind: FarmKind) =>
    'farm.v1.' + owner + '.' + kind;
  async function load(owner: string, kind: FarmKind) {
    const raw = await store.getItemAsync(key(owner, kind));
    if (raw === null) return null;
    const value = JSON.parse(raw);
    if (value.owner !== owner || value.kind !== kind)
      throw Error('Entry mismatch');
    if ('draft' in value && !('input' in value))
      return editableFarmSchema.parse({ kind, draft: value.draft });
    return decode(kind, value.input, value.flockId);
  }
  async function read(owner: string, kind: FarmKind) {
    const item = await load(owner, kind);
    return item && 'input' in item ? item : null;
  }
  const busy = new Set<string>();
  const blocked = (message: string) => new CheckpointError(message);
  async function edit(
    owner: string,
    kind: EditableFarm['kind'],
    draft: unknown | null,
  ) {
    const slot = key(owner, kind);
    if (busy.has(slot)) throw blocked('Entry is busy.');
    busy.add(slot);
    try {
      if (await read(owner, kind))
        throw blocked('Review the pending submission first.');
      if (draft === null) return await store.deleteItemAsync(slot);
      const item = editableFarmSchema.parse({ kind, draft });
      await store.setItemAsync(slot, JSON.stringify({ owner, ...item }));
    } finally {
      busy.delete(slot);
    }
  }
  async function submit(
    api: ApiClient,
    owner: string,
    job: FarmJob,
    signal?: AbortSignal,
    resume = false,
  ) {
    const slot = key(owner, job.kind);
    if (busy.has(slot)) throw blocked('A submission is already in progress.');
    busy.add(slot);
    try {
      const existing = await load(owner, job.kind).catch(() => {
        throw blocked(
          'Cannot read this protected entry. Reconcile it before continuing.',
        );
      });
      const stored = existing && 'input' in existing ? existing : null;
      if (stored && stored.input.submissionId !== job.input.submissionId)
        throw blocked('Review the unconfirmed entry on the home screen first.');
      if (!stored && resume)
        throw blocked('This submission is no longer pending.');
      if (!stored)
        await store
          .setItemAsync(slot, JSON.stringify({ owner, ...job }))
          .catch(() => {
            throw blocked(
              'Unable to protect this submission. Nothing was sent.',
            );
          });
      let result;
      try {
        if (signal?.aborted) throw Error('Entry interrupted');
        result = await send(api, stored ?? job, signal);
      } catch (error) {
        if (!stored && isDefiniteRejection(error)) {
          if (existing)
            await store.setItemAsync(
              slot,
              JSON.stringify({ owner, ...existing }),
            );
          else await store.deleteItemAsync(slot);
        }
        throw error;
      }
      await store.deleteItemAsync(slot);
      return result;
    } finally {
      busy.delete(slot);
    }
  }
  function protect(api: ApiClient, owner: string): ApiClient {
    return {
      ...api,
      recordFeedProduction: (input, opts) =>
        submit(api, owner, decode('batch', input), opts?.signal),
      recordFeedDistribution: (input, opts) =>
        input.action === 'movement'
          ? submit(
              api,
              owner,
              decode(
                input.direction === 'return' ? 'returnFeed' : 'movement',
                input,
              ),
              opts?.signal,
            )
          : api.recordFeedDistribution(input, opts),
      recordEggStock: (input, opts) =>
        input.action === 'storage'
          ? submit(api, owner, decode('storage', input), opts?.signal)
          : api.recordEggStock(input, opts),
      recordOtherPurchase: (input, opts) =>
        input.action === 'chickPurchase'
          ? submit(api, owner, decode('chicks', input), opts?.signal)
          : api.recordOtherPurchase(input, opts),
      recordFlockHealth: (input, opts) =>
        input.action === 'stage' || input.action === 'vaccination'
          ? submit(api, owner, decode(input.action, input), opts?.signal)
          : api.recordFlockHealth(input, opts),
      createFlock: (input, opts) =>
        submit(api, owner, decode('arrival', input), opts?.signal),
      recordFlockMovement: (id, input, opts) =>
        submit(api, owner, decode('transfer', input, id), opts?.signal),
      recordFlockMortality: (id, input, opts) =>
        submit(api, owner, decode('mortality', input, id), opts?.signal),
    };
  }
  return {
    edit,
    load,
    read,
    protect,
    retry: (api: ApiClient, owner: string, job: FarmJob, signal: AbortSignal) =>
      submit(api, owner, job, signal, true),
  };
}
