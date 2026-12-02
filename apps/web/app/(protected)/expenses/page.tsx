import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFeedback } from '@/components/admin/form-feedback';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  ExpenseCategoryForm,
  ExpenseForm,
} from '@/components/admin/expense-forms';
import { PageHeader } from '@/components/admin/page-header';
import { ReportDateForm } from '@/components/admin/report-date-form';
import { resolveReportDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Expenses' };

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string | string[] }>;
}) {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fexpenses');
  const header = (
    <PageHeader
      title="Expenses"
      description="Record expenses and review daily category totals."
    />
  );
  if (access.status === 'forbidden')
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const { supabase, session } = access;
  const canRead = session.permissions.includes('expenses.read');
  const canCreate = session.permissions.includes('expenses.create');
  const canManage = session.roles.some(({ code }) => code === 'admin');
  if (!canRead && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const date = resolveReportDate((await searchParams).date);
  const [categories, totals, history] = await Promise.all([
    canCreate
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
  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {canCreate && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Record an expense
            </h2>
            <ExpenseForm categories={categories?.data ?? []} />
          </AdminPanel>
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
                  <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                    {totals.data.map((row) => (
                      <li key={row.category_id}>
                        {row.category_name} · ₹{row.total_amount}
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
                <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                  {history?.data?.map((row) => (
                    <li key={row.id}>
                      {row.category} · ₹{row.amount} · {row.payment_method}
                      {row.remarks && ` · ${row.remarks}`}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </AdminPanel>
        )}
        {canManage && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Expense categories
            </h2>
            <ExpenseCategoryForm />
          </AdminPanel>
        )}
      </div>
    </>
  );
}
