import type { ApiClient } from '@poultry/api-client';
import { flockBatchCodeFromUuid } from '@poultry/validation/flock-batch-code';
import {
  createFlockRequestSchema,
  type CreateFlockRequest,
} from '@poultry/validation';
import { farmDate } from './date';

export interface PlacementDraft {
  rowId: string;
  shedId: string;
  birdCount: string;
}

export const stageChoices = ['Chicks', 'Growers', 'Layers'] as const;
export interface FlockArrivalDraft {
  stage: (typeof stageChoices)[number] | 'Custom' | '';
  customStage: string;
  purchase?: CreateFlockRequest['purchase'];
  batchCode: string;
  breedId: string;
  arrivalDate: string;
  ageAtArrival: string;
  ageUnit: CreateFlockRequest['ageUnit'];
  birdsHoused: string;
  placements: PlacementDraft[];
}

export function newFlockArrivalDraft(
  rowId: string,
  shedId = '',
): FlockArrivalDraft {
  return {
    stage: '',
    customStage: '',
    batchCode: flockBatchCodeFromUuid(rowId),
    breedId: '',
    arrivalDate: farmDate(),
    ageAtArrival: '',
    ageUnit: 'days',
    birdsHoused: '',
    placements: [{ rowId, shedId, birdCount: '' }],
  };
}

function wholeCount(value: string): number {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}

export function flockAllocation(draft: FlockArrivalDraft) {
  const allocated = draft.placements.reduce(
    (sum, placement) => sum + wholeCount(placement.birdCount || '0'),
    0,
  );
  const housed = wholeCount(draft.birdsHoused || '0');
  return Number.isSafeInteger(housed) && Number.isSafeInteger(allocated)
    ? { allocated, remaining: housed - allocated }
    : null;
}

export function parseFlockArrival(
  draft: FlockArrivalDraft,
  submissionId: string,
) {
  const {
    birdsHoused,
    ageAtArrival,
    placements,
    stage,
    customStage,
    ...details
  } = draft;
  return createFlockRequestSchema.safeParse({
    ...details,
    ...(stage
      ? { initialStage: stage === 'Custom' ? customStage : stage }
      : {}),
    birdsHoused: wholeCount(birdsHoused),
    ageAtArrival: wholeCount(ageAtArrival),
    placements: placements.map(({ shedId, birdCount }) => ({
      shedId,
      birdCount: wholeCount(birdCount),
    })),
    submissionId,
  });
}

// Offer an explicit shortcut only for an empty, selected placement.
export function remainingForPlacement(
  draft: FlockArrivalDraft,
  row: PlacementDraft,
) {
  if (!row.shedId || row.birdCount.trim()) return null;
  const remaining = flockAllocation(draft)?.remaining;
  return remaining && remaining > 0 && remaining <= 2147483647
    ? remaining
    : null;
}

export async function loadPurchaseSuppliers(
  api: Pick<ApiClient, 'listPurchaseSuppliers'>,
  signal: AbortSignal,
) {
  const records = new Map<string, string>();
  const perPage = 100;
  for (let page = 1; !signal.aborted; page++) {
    const rows = await api.listPurchaseSuppliers({ page, perPage, signal });
    for (const { id, name } of rows) records.set(id, name);
    if (rows.length < perPage) break;
  }
  return Array.from(records, ([id, name]) => ({ id, name }));
}
