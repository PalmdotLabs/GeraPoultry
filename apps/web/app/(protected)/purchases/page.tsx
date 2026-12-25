import Link from 'next/link';
import { dayLabel } from '@/components/admin/format';
import { getAdminAccess } from '@/components/admin/server-access';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { AdminPanel } from '@/components/admin/admin-panel';
import { PageHeader } from '@/components/admin/page-header';
import { DatePicker } from '@/components/ui/date-picker';
import { DatePresets } from '@/components/admin/date-presets';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { readPurchases } from '@/lib/server/register';
import {
  resolveSpendingFilters,
  purchaseReportCategories,
  spendingQuery,
} from '@/lib/server/spending-report';
import { calculate } from '@/lib/operations';
import {
  FarmListPagination,
  FarmListRetry,
} from '@/components/admin/farm-list-controls';
export const metadata = { title: 'Purchase register' };
export default async function PurchaseRegister({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await getAdminAccess('purchases.read', '/purchases');
  if (access.status !== 'allowed') return <AdminForbiddenState />;
  const query = await searchParams;
  const { filters } = resolveSpendingFilters(query);
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const sort =
    query.sort === 'oldest' ||
    query.sort === 'supplier' ||
    query.sort === 'amount'
      ? query.sort
      : 'newest';
  const valid = filters && !filters.category.startsWith('expense:');
  const rows = valid
    ? await readPurchases(
        access.supabase,
        filters.from,
        filters.to,
        filters.category,
      )
    : null;
  const matching = rows?.filter((row) =>
    [
      row.category_name,
      row.supplier,
      row.remarks,
      row.description,
      row.record_id,
    ]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  if (sort === 'oldest') matching?.reverse();
  if (sort === 'supplier')
    matching?.sort((a, b) =>
      (a.supplier ?? '').localeCompare(b.supplier ?? ''),
    );
  if (sort === 'amount')
    matching?.sort((a, b) => Number(calculate(b.amount, a.amount, 'subtract')));
  const page = filters?.page ?? 1;
  return (
    <>
      <PageHeader
        title="Purchase register"
        description="Find ingredient, medicine, vaccine, chick, egg and paper tray purchases. Open an entry to check its source."
      />
      <AdminPanel>
        <form className="flex flex-wrap gap-3 items-end" method="get">
          <FormField>
            <DatePicker
              name="from"
              label="From"
              defaultValue={filters?.from}
              required
            />
          </FormField>
          <FormField>
            <DatePicker
              name="to"
              label="Through"
              defaultValue={filters?.to}
              required
            />
          </FormField>
          <FormFieldLabel>
            Purchase type
            <select
              name="category"
              defaultValue={filters?.category}
              className="rounded-md border h-10 bg-background px-2"
            >
              <option value="">All purchases</option>
              {purchaseReportCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormFieldLabel>
          <FormFieldLabel>
            Supplier, item or reference
            <Input name="q" maxLength={120} defaultValue={q} />
          </FormFieldLabel>
          <FormFieldLabel>
            Sort by
            <select
              name="sort"
              defaultValue={sort}
              className="rounded-md border h-10 bg-background px-2"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="supplier">Supplier</option>
              <option value="amount">Highest amount</option>
            </select>
          </FormFieldLabel>
          <Button type="submit">Search</Button>
          <DatePresets />
        </form>
        {!valid ? (
          <p role="alert">Check the date range and purchase type.</p>
        ) : !matching ? (
          <FarmListRetry
            title="Could not load purchases"
            message="Try the search again."
          />
        ) : (
          <>
            <strong>
              {matching.length} purchases · ₹
              {matching.reduce(
                (n, row) => calculate(n, row.amount, 'add') ?? n,
                '0',
              )}
            </strong>
            <ul className="divide-y">
              {matching.slice((page - 1) * 50, page * 50).map((row) => (
                <li
                  className="py-3 flex flex-wrap justify-between gap-2 text-sm"
                  key={row.record_type + row.record_id}
                >
                  <Link
                    className="font-semibold text-primary underline wrap-anywhere"
                    href={
                      '/reports/spending/' +
                      row.record_type +
                      '/' +
                      row.record_id +
                      '?' +
                      spendingQuery({ ...filters, page: 1 })
                    }
                  >
                    {row.description} · #{row.record_id.slice(0, 8)}
                  </Link>
                  <span>
                    {dayLabel(row.entry_date)} · {row.supplier ?? '—'} ·{' '}
                    {row.category_name}
                  </span>
                  {row.quantity && (
                    <span>
                      {row.quantity} · ₹
                      {calculate(
                        row.amount,
                        row.quantity.split(' ')[0],
                        'rate',
                      )}{' '}
                      per unit
                    </span>
                  )}
                  {row.remarks && <span>{row.remarks}</span>}
                  <strong>₹{row.amount}</strong>
                </li>
              ))}
            </ul>
            <FarmListPagination
              path={
                '/purchases?' +
                spendingQuery({ ...filters, page: 1 }) +
                '&q=' +
                encodeURIComponent(q) +
                '&sort=' +
                sort
              }
              page={page}
              perPage={50}
              label="Purchase pages"
              total={matching.length}
            />
          </>
        )}
      </AdminPanel>
    </>
  );
}
