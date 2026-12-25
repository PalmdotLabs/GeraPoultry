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

export type DispatchRates = {
  plastic?: string;
  paper?: string;
  loose?: string;
};

export function dispatchSplit(eggs: number, mode: string, plastic: string) {
  const full =
    Number.isSafeInteger(eggs) && eggs > 0 ? Math.floor(eggs / 30) : 0;
  const loose = Number.isSafeInteger(eggs) && eggs > 0 ? eggs % 30 : 0;
  const count =
    !full || mode === 'paper'
      ? 0
      : mode === 'plastic'
        ? full
        : mode === 'mixed' &&
            /^\d+$/.test(plastic) &&
            Number(plastic) > 0 &&
            Number(plastic) < full
          ? Number(plastic)
          : undefined;
  return {
    full,
    loose,
    plastic: count,
    paper: count === undefined ? undefined : full - count,
  };
}

// Accumulate exact decimal products, then round once for the entire invoice.
export function dispatchTotal(
  eggs: number,
  plastic: number,
  paper: number,
  rates: DispatchRates,
) {
  if (
    !Number.isSafeInteger(eggs) ||
    eggs <= 0 ||
    eggs > 2147483647 ||
    ![plastic, paper].every((n) => Number.isInteger(n) && n >= 0) ||
    plastic + paper !== Math.floor(eggs / 30)
  )
    return;
  let numerator = 0n,
    scale = 1n;
  const counts = { plastic: plastic * 30, paper: paper * 30, loose: eggs % 30 };
  for (const key of ['plastic', 'paper', 'loose'] as const) {
    const value = rates[key];
    if (!counts[key]) {
      if (value !== undefined) return;
      continue;
    }
    const rate = value && value.length <= 40 && decimal(value);
    if (!rate || !rate.n) return;
    const next = rate.d > scale ? rate.d : scale;
    numerator =
      numerator * (next / scale) +
      BigInt(counts[key]) * rate.n * (next / rate.d);
    scale = next;
  }
  const cents = (numerator * 100n + scale / 2n) / scale;
  if (!cents) return;
  return String(cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
}

export const brokerageMethods = [
  { id: 'fixed', name: 'Fixed amount (₹)' },
  { id: 'kg', name: 'Per kg (₹)' },
  { id: 'quintal', name: 'Per quintal (₹ / 100 kg)' },
  { id: 'percent', name: 'Percentage (%)' },
];
export type MaterialPrice = { purchaseCost?: string; materialRate?: string };
export type Brokerage = { brokerId: string; method: string; value: string };

// Only the edited price is authoritative. Never round-trip a displayed rate.
export function materialPreview(
  kg: string,
  price: MaterialPrice,
  broker?: Brokerage,
) {
  if (price.materialRate !== undefined && price.purchaseCost !== undefined)
    return;
  const quantity = decimal(kg);
  if (!quantity?.n) return;
  const material =
    price.materialRate === undefined
      ? price.purchaseCost
      : calculate(kg, price.materialRate, 'price');
  if (!material || !decimal(material)) return;
  const rate = price.materialRate ?? calculate(material, kg, 'rate');
  let fee = '0.00';
  if (broker) {
    const input = decimal(broker.value);
    if (!input || !brokerageMethods.some((m) => m.id === broker.method)) return;
    const base =
      broker.method === 'percent'
        ? decimal(material)!
        : broker.method === 'fixed'
          ? { n: 1n, d: 1n }
          : quantity;
    const divisor =
      base.d *
      input.d *
      (['quintal', 'percent'].includes(broker.method) ? 100n : 1n);
    const cents = (100n * input.n * base.n + divisor / 2n) / divisor;
    fee = String(cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
  }
  const total = calculate(material, fee, 'add')!;
  return { material, rate, fee, total, unit: calculate(total, kg, 'rate') };
}
export function materialSummary(
  kg: string,
  price: MaterialPrice,
  broker?: Brokerage,
) {
  const p = materialPreview(kg, price, broker);
  return p
    ? 'Material ₹' +
        p.material +
        ' · ₹' +
        p.rate +
        '/kg' +
        (broker
          ? '\nBrokerage ₹' +
            p.fee +
            ' · Stock cost ₹' +
            p.total +
            ' · ₹' +
            p.unit +
            '/kg'
          : '')
    : '';
}
export function balanceLabel(value: string) {
  return value.startsWith('-')
    ? '₹' + value.slice(1) + ' advance'
    : /^0+([.]0+)?$/.test(value)
      ? 'Settled'
      : '₹' + value + ' due';
}
export function afterPayment(balance: string, amount: string) {
  if (!balance.startsWith('-')) return calculate(balance, amount, 'subtract');
  const credit = calculate(balance.slice(1), amount, 'add');
  return credit && '-' + credit;
}
export type BrokerEffect = {
  name: string | null;
  balance: string | null;
  charge: string;
  paid: string;
};
export function correctionPreview(
  effect: BrokerEffect | undefined,
  fields: Record<string, string> | null,
) {
  if (!effect?.name || !effect.balance) return '';
  const before = toPaise(effect.balance);
  let delta = toPaise(effect.paid) - toPaise(effect.charge);
  if (fields) {
    if ('amount' in fields) {
      if (!decimal(fields.amount)) return 'Check payment amount.';
      delta -= toPaise(fields.amount);
    } else {
      const p = materialPreview(
        fields.quantity_kg,
        {
          purchaseCost: fields.material_cost,
          materialRate: fields.material_rate,
        },
        {
          brokerId: '',
          method: fields.brokerage_method,
          value: fields.brokerage_value,
        },
      );
      if (!p) return 'Check quantity, material price and brokerage.';
      delta += toPaise(p.fee);
    }
  }
  const next = before + delta;
  const amount = next < 0n ? -next : next;
  return (
    effect.name +
    ' · ' +
    balanceLabel(effect.balance) +
    ' → ' +
    balanceLabel(
      (next < 0n ? '-' : '') +
        String(amount / 100n) +
        '.' +
        String(amount % 100n).padStart(2, '0'),
    ) +
    (next < 0n
      ? ' · Warning: excess will carry forward to future brokerage.'
      : '')
  );
}
function toPaise(value: string) {
  const [whole, part = ''] = value.replace(/^-/, '').split('.');
  return (
    BigInt(whole + part.padEnd(2, '0').slice(0, 2)) *
    (value.startsWith('-') ? -1n : 1n)
  );
}
