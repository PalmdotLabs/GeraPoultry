import { flockBatchCodeFromUuid } from '@poultry/domain';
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

export interface FlockArrivalDraft {
  batchCode: string;
  breedId: string;
  arrivalDate: string;
  ageAtArrival: string;
  ageUnit: CreateFlockRequest['ageUnit'];
  birdsHoused: string;
  placements: PlacementDraft[];
}

export function newFlockArrivalDraft(rowId: string): FlockArrivalDraft {
  return {
    batchCode: flockBatchCodeFromUuid(rowId),
    breedId: '',
    arrivalDate: farmDate(),
    ageAtArrival: '',
    ageUnit: 'days',
    birdsHoused: '',
    placements: [{ rowId, shedId: '', birdCount: '' }],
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
  const { birdsHoused, ageAtArrival, placements, ...details } = draft;
  return createFlockRequestSchema.safeParse({
    ...details,
    birdsHoused: wholeCount(birdsHoused),
    ageAtArrival: wholeCount(ageAtArrival),
    placements: placements.map(({ shedId, birdCount }) => ({
      shedId,
      birdCount: wholeCount(birdCount),
    })),
    submissionId,
  });
}
