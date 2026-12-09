import { WorkspaceOverlay } from '@/components/admin/workspace-overlay';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFeedback } from '@/components/admin/form-feedback';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  ExpenseAmountCorrectionForm,
  ExpenseForm,
} from '@/components/admin/expense-forms';
import { AdminTable } from '@/components/admin/admin-table';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { PageHeader } from '@/components/admin/page-header';
import { ReportDateForm } from '@/components/admin/report-date-form';
import { resolveReportDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Expenses' };

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string | string[]; entry?: string }>;
}) {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fexpenses');
  if (access.status === 'forbidden') return <AdminForbiddenState />;
  const { supabase, session } = access;
  const canRead = session.permissions.includes('expenses.read');
  const canCreate = session.permissions.includes('expenses.create');
  const canManage = session.roles.some(({ code }) => code === 'admin');
  if (!canRead && !canCreate) return <AdminForbiddenState />;
  const query = await searchParams;
  const date = resolveReportDate(query.date);
  const entry = canCreate && (!canRead || query.entry === 'new');
  const entryPage = entry && !canRead;
  const href = date.success ? `/expenses?date=${date.data}` : '/expenses';
  const header = (
    <PageHeader
      title={entryPage ? 'Record expense' : 'Expenses'}
      description={
        entryPage
          ? 'Enter the amount, payment method and date.'
          : 'Review posted expense entries and category totals for a date.'
      }
      actions={
        <>
          {!entryPage && canCreate && (
            <WorkspaceAction
              href={`${href}${date.success ? '&' : '?'}entry=new`}
              primary
              scroll={false}
              id="new-expense"
            >
              Record expense
            </WorkspaceAction>
          )}
          {!entryPage && canManage && (
            <WorkspaceAction href="/settings/expense-categories">
              Manage categories
            </WorkspaceAction>
          )}
        </>
      }
    />
  );
  const [categories, totals, history] = await Promise.all([
    entry
      ? supabase.from('expense_categories').select('id,name').order('name')
      : null,
    canRead && date.success
      ? supabase.rpc('get_daily_expense_totals', { p_expense_date: date.data })
      : null,
    canRead && date.success
      ? supabase
          .from('expense_history')
          .select('*')
          .eq('expense_date', date.data)
          .order('id')
          .limit(50)
      : null,
  ]);
  if (categories?.error || totals?.error || history?.error) {
    return (
      <>
        {header}
        <FarmListRetry
          title="Could not load expense records"
          message="Try loading these records again."
        />
      </>
    );
  }
  const form = entry && (
    <ExpenseForm
      categories={categories?.data ?? []}
      date={date.success ? date.data : undefined}
      canManage={canManage}
    />
  );
  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {entryPage && <AdminPanel className="max-w-3xl">{form}</AdminPanel>}
        {canRead && canCreate && (
          <WorkspaceOverlay
            title="Record expense"
            panel
            active={entry}
            closeHref={href}
            focusId="new-expense"
          >
            {form}
          </WorkspaceOverlay>
        )}
        {canRead && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Expenses by date
            </h2>
            <ReportDateForm date={date.success ? date.data : undefined} />
            {!date.success && (
              <FormFeedback tone="error">
                Choose a valid report date.
              </FormFeedback>
            )}
            {totals?.data &&
              (totals.data.length === 0 ? (
                <EmptyRecords>No expenses recorded on this date.</EmptyRecords>
              ) : (
                <>
                  <h3 className="text-sm font-semibold">Category totals</h3>
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {totals.data.map((row) => (
                      <li
                        key={row.category_id}
                        data-tone="gold"
                        className="metric-tile"
                      >
                        <span className="text-sm">{row.category_name}</span>
                        <strong className="text-2xl tabular-nums">
                          ₹{row.total_amount}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </>
              ))}
            {Boolean(history?.data?.length) && (
              <>
                <h3 className="text-sm font-semibold">
                  Expense records (up to 50)
                </h3>
                <AdminTable aria-label="Expense records">
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col">Amount (₹)</th>
                      <th scope="col">Payment method</th>
                      <th scope="col">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history?.data?.map((row) => (
                      <tr key={row.id}>
                        <td>{row.category}</td>
                        <td>
                          <span className="tabular-nums">{row.amount}</span>
                          {row.correction_version > 0 && (
                            <span className="block text-xs text-muted-foreground">
                              Originally ₹{row.original_amount}
                            </span>
                          )}
                          {canManage && (
                            <details className="mt-2 max-w-lg">
                              <summary className="cursor-pointer py-1 text-sm font-semibold text-primary">
                                Correct amount
                              </summary>
                              <ExpenseAmountCorrectionForm
                                key={row.correction_version}
                                expenseId={row.id}
                                version={row.correction_version}
                                currentAmount={row.amount ?? ''}
                              />
                            </details>
                          )}
                        </td>
                        <td>{row.payment_method}</td>
                        <td>{row.remarks || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </>
            )}
          </AdminPanel>
        )}
      </div>
    </>
  );
}
