import {
  countCollectedEggs,
  recordEggCollectionRequestSchema,
} from '@poultry/validation';
import { farmDate } from '../farm/date';

export const eggQualities = [
  { key: 'good', label: 'Good eggs' },
  { key: 'cracked', label: 'Cracked or broken eggs' },
  { key: 'dirty', label: 'Dirty or stained eggs' },
] as const;

export type EggQuality = (typeof eggQualities)[number]['key'];
export type QuantityField = 'trays' | 'looseEggs';

type Quantities = Record<EggQuality, Record<QuantityField, string>>;

export interface EggCollectionDraft {
  collectionDate: string;
  shift: string;
  shedId: string;
  gradeId: string;
  flockId: string;
  quantities: Quantities;
}

export function newCollectionDraft(date = new Date()): EggCollectionDraft {
  return {
    collectionDate: farmDate(date),
    shift: '',
    shedId: '',
    gradeId: '',
    flockId: '',
    quantities: {
      good: { trays: '', looseEggs: '' },
      cracked: { trays: '', looseEggs: '' },
      dirty: { trays: '', looseEggs: '' },
    },
  };
}

function wholeQuantity(value: string) {
  const trimmed = value.trim();
  return /^\d*$/.test(trimmed) ? Number(trimmed) : NaN;
}

function readQuantity({ trays, looseEggs }: Quantities[EggQuality]) {
  return { trays: wholeQuantity(trays), looseEggs: wholeQuantity(looseEggs) };
}

export function draftEggTotal(draft: EggCollectionDraft) {
  const total = eggQualities.reduce(
    (sum, { key }) =>
      sum + countCollectedEggs(readQuantity(draft.quantities[key])),
    0,
  );
  return Number.isSafeInteger(total) ? total : null;
}

export function parseEggCollectionDraft(
  draft: EggCollectionDraft,
  submissionId: string,
) {
  const { quantities, flockId, ...details } = draft;
  return recordEggCollectionRequestSchema.safeParse({
    ...details,
    flockId: flockId === 'shed' ? null : flockId || null,
    good: readQuantity(quantities.good),
    cracked: readQuantity(quantities.cracked),
    dirty: readQuantity(quantities.dirty),
    submissionId,
  });
}

export function nextGradeDraft(
  previous: EggCollectionDraft,
): EggCollectionDraft {
  const { collectionDate, shift, shedId, flockId } = previous;
  return { ...newCollectionDraft(), collectionDate, shift, shedId, flockId };
}

export function chooseCollectionShed(
  draft: EggCollectionDraft,
  shedId: string,
) {
  return draft.shedId === shedId ? draft : { ...draft, shedId, flockId: '' };
}
