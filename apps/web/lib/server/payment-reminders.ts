import { cache } from 'react';
import type { Database } from '@poultry/types';
import type { AuthenticatedSession } from './session-context';

type Client = AuthenticatedSession['supabase'];
type SalesRpc = 'get_customer_open_sales' | 'get_feed_open_sales';
type Sale = Database['public']['Functions'][SalesRpc]['Returns'][number];
export type OpenSale = Sale & { kind: 'egg' | 'feed' };
export type SaleType = 'all' | OpenSale['kind'];
export type DueFilter = 'all' | 'overdue' | 'today';

export function receivablesHref(type: SaleType, due: DueFilter, sale?: string) {
  const params = new URLSearchParams();
  if (type !== 'all') params.set('type', type);
  if (due !== 'all') params.set('due', due);
  if (sale) {
    params.set('entry', 'new');
    params.set('sale', sale);
  }
  return params.size ? '/receivables?' + params : '/receivables';
}

// PostgREST caps result sizes. Never present a truncated balance as the total.
async function loadSales(
  db: Client,
  rpc: SalesRpc,
  today: string,
  dueOnly: boolean,
) {
  const rows = new Map<string, Sale>();
  let total: number | null = null;
  do {
    const query = db.rpc(rpc, { p_today: today }, { count: 'exact' });
    if (dueOnly) query.lte('due_on', today);
    const { data, count, error } = await query
      .order('due_on')
      .order('id')
      .range(rows.size, rows.size + 499);
    if (error || !data || count === null || (total !== null && count !== total))
      return null;
    total = count;
    for (const row of data) {
      if (rows.has(row.id) || !/^\d+(?:\.\d{1,2})?$/.test(row.outstanding))
        return null;
      rows.set(row.id, row);
    }
    if (!data.length && rows.size < total) return null;
  } while (rows.size < total);
  return rows.size === total ? rows : null;
}

// Both RPCs use the signed-in user's permissions. The shared ledger already
// contains feed sales, so use the feed subset to label them, never add it twice.
export const readOpenSales = cache(
  async (
    db: Client,
    today: string,
    type: SaleType,
    dueOnly = false,
  ): Promise<OpenSale[] | null> => {
    const [all, feed] = await Promise.all([
      type === 'feed'
        ? null
        : loadSales(db, 'get_customer_open_sales', today, dueOnly),
      loadSales(db, 'get_feed_open_sales', today, dueOnly),
    ]);
    if (!feed || (type !== 'feed' && !all)) return null;
    if (all) {
      for (const row of feed.values()) {
        if (all.get(row.id)?.outstanding !== row.outstanding) return null;
      }
    }
    const sales: OpenSale[] = [];
    for (const row of (all ?? feed).values()) {
      const kind = feed.has(row.id) ? 'feed' : 'egg';
      if (type === 'all' || type === kind) sales.push({ ...row, kind });
    }
    return sales;
  },
);

const rupees = new Intl.NumberFormat('en-IN');

export function paymentReminders(sales: OpenSale[], today: string) {
  const overdue: OpenSale[] = [];
  const dueToday: OpenSale[] = [];
  for (const sale of sales) {
    if (sale.due_on < today) overdue.push(sale);
    else if (sale.due_on === today) dueToday.push(sale);
  }
  return { overdue, today: dueToday };
}

export function reminderTotal(sales: OpenSale[]) {
  let paise = 0n;
  for (const { outstanding } of sales) {
    const [whole, fraction = ''] = outstanding.split('.');
    paise += BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  }
  return (
    '₹' +
    rupees.format(paise / 100n) +
    '.' +
    String(paise % 100n).padStart(2, '0')
  );
}

export function ageing(sales: OpenSale[], today: string) {
  const bands = ['1–30 days', '31–60 days', '61+ days'].map((label) => ({
    label,
    rows: [] as OpenSale[],
  }));
  for (const sale of sales) {
    const days = (Date.parse(today) - Date.parse(sale.due_on)) / 86400000;
    if (days > 0) bands[days <= 30 ? 0 : days <= 60 ? 1 : 2].rows.push(sale);
  }
  return bands;
}
