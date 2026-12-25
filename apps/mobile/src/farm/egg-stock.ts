import {
  eggStockRequestSchema,
  type EggInventory,
  type EggStockRequest,
} from '@poultry/validation';
export type StorageRequest = Extract<EggStockRequest, { action: 'storage' }>;
export type MovementDraft = Omit<
  StorageRequest,
  'action' | 'submissionId' | 'eggCount'
> & { quantity: string };

export function storageLocations(
  setup: EggInventory,
  direction: MovementDraft['direction'],
) {
  return setup.locations
    .filter((row) => direction === 'recover' || row.active)
    .map(({ id, name, active }) => ({
      id,
      name: active ? name : name + ' · recovery only',
    }));
}
export function sourceBalance(setup: EggInventory, draft: MovementDraft) {
  if (!setup.stock || !draft.gradeId || !draft.locationId) return null;
  const locationId = draft.direction === 'store' ? null : draft.locationId;
  const row = setup.stock.balances.find(
    (r) => r.gradeId === draft.gradeId && r.locationId === locationId,
  );
  return (draft.dirtyOnly ? row?.dirty : row?.counted) ?? '0';
}
export function storageRequest(
  setup: EggInventory,
  draft: MovementDraft,
  submissionId: string,
): StorageRequest | string {
  if (
    !storageLocations(setup, draft.direction).some(
      (row) => row.id === draft.locationId,
    )
  )
    return 'Choose an available cold storage facility.';
  if (!setup.grades.some((row) => row.id === draft.gradeId))
    return 'Choose an egg grade.';
  if (setup.includeDirty && draft.dirtyOnly)
    return 'Dirty eggs are now included in counted stock. Review the category.';
  const { quantity, ...details } = draft;
  const result = eggStockRequestSchema.safeParse({
    ...details,
    action: 'storage',
    submissionId,
    eggCount: /^\d+$/.test(quantity.trim()) ? Number(quantity) : NaN,
  });
  if (!result.success || result.data.action !== 'storage')
    return 'Enter a positive whole number of eggs up to 2,147,483,647 and a valid date.';
  const available = sourceBalance(setup, draft);
  if (available !== null && BigInt(result.data.eggCount) > BigInt(available))
    return 'This exceeds the selected source balance. Check the quantity or refresh stock.';
  return result.data;
}
export function stockLabel(value: string) {
  return value.replace(/(\d)(?=(\d\d)*\d{3}$)/g, '$1,');
}
