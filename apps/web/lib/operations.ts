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

// Positive decimals are posted as strings. Preserve exact paise even for very large inputs.
function decimal(value: string) {
  if (value.length > 200 || !/^[0-9]+(?:[.][0-9]+)?$/.test(value)) return;
  const [whole, part = ''] = value.split('.');
  return { n: BigInt(whole + part), d: 10n ** BigInt(part.length) };
}
export function calculate(
  left: string,
  right: string,
  operation: 'price' | 'rate' | 'subtract' | 'add',
) {
  const a = decimal(left),
    b = decimal(right);
  if (!a || !b) return;
  if (operation === 'price' || operation === 'rate') {
    const n = operation === 'price' ? a.n * b.n : a.n * b.d;
    const d = operation === 'price' ? a.d * b.d : a.d * b.n;
    if (!d) return;
    const cents = (100n * n + d / 2n) / d;
    return String(cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
  }
  const d = a.d > b.d ? a.d : b.d;
  const delta =
    a.n * (d / a.d) + (operation === 'add' ? 1n : -1n) * b.n * (d / b.d);
  const abs = delta < 0n ? -delta : delta;
  const fraction = (abs % d)
    .toString()
    .padStart(String(d).length - 1, '0')
    .replace(/0+$/, '');
  return (
    (delta < 0n ? '-' : '') + String(abs / d) + (fraction ? '.' + fraction : '')
  );
}
export function addDays(date: string, days: number) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isInteger(days) ||
    days < 0 ||
    days > 3652058
  )
    return '';
  const value = new Date(date + 'T00:00:00Z');
  if (
    !Number.isFinite(value.getTime()) ||
    value.toISOString().slice(0, 10) !== date
  )
    return '';
  value.setUTCDate(value.getUTCDate() + days);
  return value.getUTCFullYear() > 9999 ? '' : value.toISOString().slice(0, 10);
}

export function eggCount(full: string, loose: string) {
  const a = Number(full),
    b = Number(loose);
  if (
    !Number.isSafeInteger(a) ||
    a < 0 ||
    !Number.isSafeInteger(b) ||
    b < 0 ||
    b >= 30 ||
    a * 30 + b > 2147483647
  )
    return;
  return a * 30 + b;
}
