export function stockCounts(row: {
  farm_good_count: string;
  farm_dirty_count: string;
  purchased_count: string;
}) {
  const sellable = BigInt(row.farm_good_count) + BigInt(row.purchased_count);
  const dirty = BigInt(row.farm_dirty_count);
  return { sellable, dirty, physical: sellable + dirty };
}

export function trays(eggs: bigint | number | string) {
  const n = BigInt(eggs);
  return (
    (n / 30n).toLocaleString('en-IN') +
    (n / 30n === 1n ? ' tray' : ' trays') +
    ' + ' +
    (n % 30n) +
    ' loose'
  );
}

export { calculate, addDays, eggCount } from '@poultry/validation/quantities';

export function eggRateLabel(row: {
  unit_price: string | null;
  dispatch_rates: unknown;
}) {
  if (row.unit_price) return '₹' + row.unit_price;
  if (!row.dispatch_rates || typeof row.dispatch_rates !== 'object') return '—';
  return Object.entries(row.dispatch_rates)
    .map(([key, price]) => key + ' ₹' + price)
    .join(' · ');
}
