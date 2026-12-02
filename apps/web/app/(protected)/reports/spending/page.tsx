import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
        <Button asChild variant="outline"><Link  href="/reports">
          All reports
        </Link></Button>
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
        <AdminPanel >
          <h2 className="text-lg font-semibold tracking-tight">Report filters</h2>
          <form className="grid min-w-0 gap-4" method="get" action={path}>
            <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-start gap-4">
              <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
                From date{' '}
                <Input
                  type="date"
                  name="from"
                  required
                  defaultValue={
                    filters?.from ??
                    (typeof input.from === 'string' ? input.from : undefined)
                  }
                />
              </label>
              <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
                To date{' '}
                <Input
                  type="date"
                  name="to"
                  required
                  defaultValue={
                    filters?.to ??
                    (typeof input.to === 'string' ? input.to : undefined)
                  }
                />
              </label>
              <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                <Label htmlFor="spending-category">Category</Label>
                <NativeSelect
                  id="spending-category"
                  name="category"
                  defaultValue={typeof selected === 'string' ? selected : ''}
                >
                  <NativeSelectOption value="">All categories</NativeSelectOption>
                  {choices.map((choice) => (
                    <NativeSelectOption key={choice.id} value={choice.id}>
                      {choice.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <Button  type="submit">
                Apply filters
              </Button>
            </div>
          </form>
          {input.error && <p role="alert">{input.error}</p>}
          {(expenseCategories?.error ||
            response?.error ||
            (data && !data.success)) && (
            <p role="alert">
              Could not load spending records. Reload and try again.
            </p>
          )}
        </AdminPanel>
        {filters && data?.success && (
          <>
            <AdminPanel >
              <h2 className="text-lg font-semibold tracking-tight">Spending by category</h2>
              <p>
                <strong>₹{data.data.total_amount} total</strong> ·{' '}
                {data.data.entry_count} records
              </p>
              {data.data.categories.length ? (
                <ul>
                  {data.data.categories.map((category) => (
                    <li key={category.category_key}>
                      {spendingCategoryName(
                        category.category_key,
                        category.category_name,
                      )}{' '}
                      · ₹{category.amount} · {category.entry_count} records
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No spending records match these filters.</p>
              )}
            </AdminPanel>
            {data.data.entry_count !== '0' && (
              <AdminPanel >
                <h2 className="text-lg font-semibold tracking-tight">Source records</h2>
                {data.data.entries.length ? (
                  <div className="min-w-0 overflow-hidden rounded-lg border">
                    <Table className="bg-card [&_thead]:bg-muted/50 min-w-full [&_td]:max-w-72">
                      <TableCaption className="sr-only">
                        Spending source records
                      </TableCaption>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Date</TableHead>
                          <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Category</TableHead>
                          <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Record</TableHead>
                          <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Supplier</TableHead>
                          <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Amount</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.data.entries.map((entry) => (
                          <TableRow key={`${entry.record_type}-${entry.record_id}`}>
                            <TableCell className="px-3 whitespace-normal wrap-anywhere">{entry.entry_date}</TableCell>
                            <TableCell className="px-3 whitespace-normal wrap-anywhere">
                              {spendingCategoryName(
                                entry.category_key,
                                entry.category_name,
                              )}
                            </TableCell>
                            <TableCell className="px-3 whitespace-normal wrap-anywhere">
                              <Link
                                className="font-medium text-primary underline underline-offset-4 hover:text-foreground"
                                href={`${path}/${entry.record_type}/${entry.record_id}?${spendingQuery(filters)}`}
                              >
                                {entry.description}
                              </Link>
                            </TableCell>
                            <TableCell className="px-3 whitespace-normal wrap-anywhere">{entry.supplier ?? '—'}</TableCell>
                            <TableCell className="px-3 whitespace-normal wrap-anywhere">₹{entry.amount}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <p>No records on this page.</p>
                )}
                {(filters.page > 1 || canAdvance) && (
                  <nav
                    className="flex flex-wrap items-center gap-3 border-t pt-4"
                    aria-label="Spending report pages"
                  >
                    {filters.page > 1 && (
                      <Button asChild variant="outline"><Link
                        
                        href={`${path}?${spendingQuery({ ...filters, page: data.data.entries.length ? filters.page - 1 : 1 })}`}
                      >
                        {data.data.entries.length
                          ? 'Previous page'
                          : 'First page'}
                      </Link></Button>
                    )}
                    <span>Page {filters.page}</span>
                    {canAdvance && (
                      <Button asChild variant="outline"><Link
                        
                        href={`${path}?${spendingQuery({ ...filters, page: filters.page + 1 })}`}
                      >
                        Next page
                      </Link></Button>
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
