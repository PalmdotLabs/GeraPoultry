import { ReportDownload } from '@/components/admin/report-download';
import { DatePresets } from '@/components/admin/date-presets';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFeedback } from '@/components/admin/form-feedback';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminTable } from '@/components/admin/admin-table';
import { FormField, FormFields } from '@/components/admin/form-layout';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { spendingReportSchema } from '@poultry/validation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';
import {
  purchaseReportCategories,
  resolveSpendingFilters,
  spendingCategoryName,
  spendingPageSize,
  spendingQuery,
  type SpendingSearch,
} from '@/lib/server/spending-report';

export const metadata: Metadata = {
  title: 'Purchases and expenses',
};
const path = '/reports/spending';

export default async function SpendingReportPage({
  searchParams,
}: {
  searchParams: Promise<SpendingSearch>;
}) {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Freports%2Fspending');
  const header = (
    <PageHeader
      title="Purchases and expenses"
      description="Review recorded spending by date and category."
      actions={
        <Button asChild variant="outline">
          <Link href="/reports">All reports</Link>
        </Button>
      }
    />
  );
  if (access.status !== 'authenticated')
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  const { session, supabase } = access;
  const canReadPurchases = session.permissions.includes('purchases.read');
  const canReadExpenses = session.permissions.includes('expenses.read');
  if (!canReadPurchases && !canReadExpenses)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const input = resolveSpendingFilters(await searchParams);
  const { filters } = input;
  const [expenseCategories, response] = await Promise.all([
    canReadExpenses
      ? supabase.from('expense_categories').select('id,name').order('name')
      : null,
    filters
      ? supabase
          .rpc('get_spending_report', {
            p_from: filters.from,
            p_to: filters.to,
            p_category: filters.category,
            p_offset: (filters.page - 1) * spendingPageSize,
          })
          .single()
      : null,
  ]);
  const data = response?.data && spendingReportSchema.safeParse(response.data);
  const choices = [
    ...(canReadPurchases ? purchaseReportCategories : []),
    ...(expenseCategories?.data ?? []).map(({ id, name }) => ({
      id: `expense:${id}`,
      name: `Expense · ${name}`,
    })),
  ];
  const selected = filters?.category ?? input.category;
  const pageLimit =
    filters && data && data.success ? BigInt(data.data.entry_count) : 0n;
  const canAdvance =
    filters && BigInt(filters.page) * BigInt(spendingPageSize) < pageLimit;

  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        <AdminPanel>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight">
              Report filters
            </h2>
            {filters && data?.success && (
              <ReportDownload
                path={path}
                filters={{
                  from: filters.from,
                  to: filters.to,
                  category: filters.category,
                }}
              />
            )}
          </div>
          <form className="grid min-w-0 gap-4" method="get" action={path}>
            <FormFields>
              <FormField>
                <DatePicker
                  label="From date"
                  name="from"
                  required
                  defaultValue={
                    filters?.from ??
                    (typeof input.from === 'string' ? input.from : undefined)
                  }
                />
              </FormField>
              <FormField>
                <DatePicker
                  label="To date"
                  name="to"
                  required
                  defaultValue={
                    filters?.to ??
                    (typeof input.to === 'string' ? input.to : undefined)
                  }
                />
              </FormField>
              <FormField>
                <Label htmlFor="spending-category">Category</Label>
                <FormSelect
                  id="spending-category"
                  name="category"
                  defaultValue={typeof selected === 'string' ? selected : ''}
                  allowEmpty
                  placeholder="All categories"
                >
                  {choices.map((choice) => (
                    <SelectItem key={choice.id} value={choice.id}>
                      {choice.name}
                    </SelectItem>
                  ))}
                </FormSelect>
              </FormField>
              <Button type="submit">Apply filters</Button>
            </FormFields>
            <DatePresets />
          </form>
          {input.error && (
            <FormFeedback tone="error">{input.error}</FormFeedback>
          )}
          {(expenseCategories?.error ||
            response?.error ||
            (data && !data.success)) && (
            <FarmListRetry
              title="Could not load spending records"
              message="Try loading these records again."
            />
          )}
        </AdminPanel>
        {filters && data?.success && (
          <>
            <AdminPanel>
              <h2 className="text-lg font-semibold tracking-tight">
                Spending by category
              </h2>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div className="metric-tile" data-tone="gold">
                  <dt className="text-sm">Total spending</dt>
                  <dd className="text-2xl font-semibold tabular-nums">
                    ₹{data.data.total_amount}
                  </dd>
                </div>
                <div className="metric-tile">
                  <dt className="text-sm">Matching records</dt>
                  <dd className="text-2xl font-semibold tabular-nums">
                    {data.data.entry_count}
                  </dd>
                </div>
              </dl>
              {data.data.categories.length ? (
                <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                  {data.data.categories.map((category) => (
                    <li
                      key={category.category_key}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                    >
                      <span className="font-medium">
                        {spendingCategoryName(
                          category.category_key,
                          category.category_name,
                        )}
                      </span>
                      <span className="flex items-baseline gap-3">
                        <span className="text-xs text-muted-foreground">
                          {category.entry_count}{' '}
                          {category.entry_count === '1' ? 'record' : 'records'}
                        </span>
                        <strong className="tabular-nums">
                          ₹{category.amount}
                        </strong>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyRecords>
                  No spending records match these filters.
                </EmptyRecords>
              )}
            </AdminPanel>
            {data.data.entry_count !== '0' && (
              <AdminPanel>
                <h2 className="text-lg font-semibold tracking-tight">
                  Source records
                </h2>
                {data.data.entries.length ? (
                  <div className="min-w-0 overflow-hidden rounded-lg border">
                    <AdminTable>
                      <TableCaption className="sr-only">
                        Spending source records
                      </TableCaption>
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col">Date</TableHead>
                          <TableHead scope="col">Category</TableHead>
                          <TableHead scope="col">Record</TableHead>
                          <TableHead scope="col">Supplier</TableHead>
                          <TableHead scope="col">Amount</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.data.entries.map((entry) => (
                          <TableRow
                            key={`${entry.record_type}-${entry.record_id}`}
                          >
                            <TableCell>{entry.entry_date}</TableCell>
                            <TableCell>
                              {spendingCategoryName(
                                entry.category_key,
                                entry.category_name,
                              )}
                            </TableCell>
                            <TableCell>
                              <Link
                                className="font-medium text-primary underline underline-offset-4 hover:text-foreground"
                                href={`${path}/${entry.record_type}/${entry.record_id}?${spendingQuery(filters)}`}
                              >
                                {entry.description}
                              </Link>
                            </TableCell>
                            <TableCell>
                              {entry.supplier ?? '—'}
                              {entry.record_type === 'ingredient' &&
                                entry.remarks && (
                                  <p className="text-muted-foreground">
                                    {entry.remarks}
                                  </p>
                                )}
                            </TableCell>
                            <TableCell>₹{entry.amount}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </AdminTable>
                  </div>
                ) : (
                  <EmptyRecords>No records on this page.</EmptyRecords>
                )}
                {(filters.page > 1 || canAdvance) && (
                  <nav
                    className="flex flex-wrap items-center gap-3 border-t pt-4"
                    aria-label="Spending report pages"
                  >
                    {filters.page > 1 && (
                      <Button asChild variant="outline">
                        <Link
                          href={`${path}?${spendingQuery({ ...filters, page: data.data.entries.length ? filters.page - 1 : 1 })}`}
                        >
                          {data.data.entries.length
                            ? 'Previous page'
                            : 'First page'}
                        </Link>
                      </Button>
                    )}
                    <span>Page {filters.page}</span>
                    {canAdvance && (
                      <Button asChild variant="outline">
                        <Link
                          href={`${path}?${spendingQuery({ ...filters, page: filters.page + 1 })}`}
                        >
                          Next page
                        </Link>
                      </Button>
                    )}
                  </nav>
                )}
              </AdminPanel>
            )}
          </>
        )}
      </div>
    </>
  );
}
