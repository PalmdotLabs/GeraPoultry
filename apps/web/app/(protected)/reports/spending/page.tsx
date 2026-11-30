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
  title: 'Purchases and expenses | Fieldbook',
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
        <Link className="button button-secondary" href="/reports">
          All reports
        </Link>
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
      <div className="admin-detail-stack">
        <section className="admin-panel admin-form-panel">
          <h2>Report filters</h2>
          <form className="admin-form" method="get" action={path}>
            <div className="flock-fields">
              <label className="field">
                From date{' '}
                <input
                  type="date"
                  name="from"
                  required
                  defaultValue={
                    filters?.from ??
                    (typeof input.from === 'string' ? input.from : undefined)
                  }
                />
              </label>
              <label className="field">
                To date{' '}
                <input
                  type="date"
                  name="to"
                  required
                  defaultValue={
                    filters?.to ??
                    (typeof input.to === 'string' ? input.to : undefined)
                  }
                />
              </label>
              <div className="field">
                <label htmlFor="spending-category">Category</label>
                <select
                  id="spending-category"
                  name="category"
                  defaultValue={typeof selected === 'string' ? selected : ''}
                >
                  <option value="">All categories</option>
                  {choices.map((choice) => (
                    <option key={choice.id} value={choice.id}>
                      {choice.name}
                    </option>
                  ))}
                </select>
              </div>
              <button className="button button-primary" type="submit">
                Apply filters
              </button>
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
        </section>
        {filters && data?.success && (
          <>
            <section className="admin-panel admin-form-panel">
              <h2>Spending by category</h2>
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
            </section>
            {data.data.entry_count !== '0' && (
              <section className="admin-panel admin-form-panel">
                <h2>Source records</h2>
                {data.data.entries.length ? (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <caption className="sr-only">
                        Spending source records
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Date</th>
                          <th scope="col">Category</th>
                          <th scope="col">Record</th>
                          <th scope="col">Supplier</th>
                          <th scope="col">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.data.entries.map((entry) => (
                          <tr key={`${entry.record_type}-${entry.record_id}`}>
                            <td>{entry.entry_date}</td>
                            <td>
                              {spendingCategoryName(
                                entry.category_key,
                                entry.category_name,
                              )}
                            </td>
                            <td>
                              <Link
                                className="text-link"
                                href={`${path}/${entry.record_type}/${entry.record_id}?${spendingQuery(filters)}`}
                              >
                                {entry.description}
                              </Link>
                            </td>
                            <td>{entry.supplier ?? '—'}</td>
                            <td>₹{entry.amount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>No records on this page.</p>
                )}
                {(filters.page > 1 || canAdvance) && (
                  <nav
                    className="admin-form-actions"
                    aria-label="Spending report pages"
                  >
                    {filters.page > 1 && (
                      <Link
                        className="button button-secondary"
                        href={`${path}?${spendingQuery({ ...filters, page: data.data.entries.length ? filters.page - 1 : 1 })}`}
                      >
                        {data.data.entries.length
                          ? 'Previous page'
                          : 'First page'}
                      </Link>
                    )}
                    <span>Page {filters.page}</span>
                    {canAdvance && (
                      <Link
                        className="button button-secondary"
                        href={`${path}?${spendingQuery({ ...filters, page: filters.page + 1 })}`}
                      >
                        Next page
                      </Link>
                    )}
                  </nav>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
