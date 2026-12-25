import {
  flockHealthRequestSchema,
  henDayQuerySchema,
  otherPurchasesRequestSchema,
  type FlockHealthRequest,
  type OtherPurchasesRequest,
  type HenDayQuery,
} from '@poultry/validation';

export type StageRequest = Extract<FlockHealthRequest, { action: 'stage' }>;
export type ChickRequest = Extract<
  OtherPurchasesRequest,
  { action: 'chickPurchase' }
>;
export function prepareStage(
  flockId: string,
  stage: string,
  submissionId: string,
): StageRequest | string {
  const parsed = flockHealthRequestSchema.safeParse({
    action: 'stage',
    flockId,
    stage,
    submissionId,
  });
  return parsed.success && parsed.data.action === 'stage'
    ? parsed.data
    : 'Choose a stage or enter a custom stage name.';
}
export function prepareChicks(
  flockId: string,
  supplierId: string,
  purchasedOn: string,
  purchaseCost: string,
  submissionId: string,
): ChickRequest | string {
  if (!supplierId) return 'Choose the chick supplier.';
  const parsed = otherPurchasesRequestSchema.safeParse({
    action: 'chickPurchase',
    flockId,
    supplierId,
    purchasedOn,
    purchaseCost,
    submissionId,
  });
  return parsed.success && parsed.data.action === 'chickPurchase'
    ? parsed.data
    : 'Check the purchase date and enter a valid non-negative cost.';
}
export function henDayQuery(
  shedId: string,
  date: string,
  count: string,
): HenDayQuery | null {
  const hens = count.trim();
  const result = henDayQuerySchema.safeParse({
    shedId,
    date,
    ...(hens
      ? { liveLayingHens: /^\d+$/.test(hens) ? Number(hens) : NaN }
      : {}),
  });
  return result.success ? result.data : null;
}
