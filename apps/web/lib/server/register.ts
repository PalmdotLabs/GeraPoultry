import type { AuthenticatedSession } from './session-context';
import { spendingReportSchema } from '@poultry/validation';
import { spendingPageSize } from './spending-report';
type Db = AuthenticatedSession['supabase'];
export async function readPurchases(
  db: Db,
  from: string,
  to: string,
  category: string,
) {
  const rows = new Map<
    string,
    ReturnType<typeof spendingReportSchema.parse>['entries'][number]
  >();
  let expected: number | undefined;
  do {
    const res = await db
      .rpc('get_spending_report', {
        p_from: from,
        p_to: to,
        p_category: category,
        p_offset: rows.size,
      })
      .single();
    const page = spendingReportSchema.safeParse(res.data);
    if (res.error || !page.success) return null;
    const total = Number(page.data.entry_count);
    if (expected !== undefined && total !== expected) return null;
    expected = total;
    for (const row of page.data.entries) {
      const key = row.record_type + row.record_id;
      if (rows.has(key)) return null;
      rows.set(key, row);
    }
    if (
      rows.size > expected ||
      (page.data.entries.length < spendingPageSize && rows.size !== expected)
    )
      return null;
  } while (rows.size < expected);
  return [...rows.values()].filter((row) => row.record_type !== 'expense');
}
export async function readExpenseRange(
  db: Db,
  from: string,
  to: string,
  search: string,
) {
  const rows = new Map<
    string,
    import('@poultry/types').Database['public']['Views']['expense_history']['Row']
  >();
  let expected: number | undefined;
  do {
    const page = await db
      .from('expense_history')
      .select('*', { count: 'exact' })
      .gte('expense_date', from)
      .lte('expense_date', to)
      .order('expense_date', { ascending: false })
      .order('id')
      .range(rows.size, rows.size + 499);
    if (
      page.error ||
      page.count === null ||
      (expected !== undefined && expected !== page.count)
    )
      return null;
    expected = page.count;
    if (!page.data.length && rows.size !== expected) return null;
    for (const row of page.data) {
      if (rows.has(row.id) || row.amount === null) return null;
      rows.set(row.id, row);
    }
  } while (rows.size < expected);
  if (rows.size !== expected) return null;
  return [...rows.values()].filter((row) =>
    [row.payment_method, row.category, row.remarks]
      .join(' ')
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
}
