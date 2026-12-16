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
import { DatePresets } from '@/components/admin/date-presets';
import { DatePicker } from '@/components/ui/date-picker';
import { FormFieldLabel, FormField } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { calculate } from '@/lib/operations';
import { readExpenseRange } from '@/lib/server/register';
import { resolveReportRange, currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Expenses' };

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string | string[];
    entry?: string;
    from?: string;
    to?: string;
    q?: string;
  }>;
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
  const range = resolveReportRange(query);
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const date = {
    success: range.valid,
    data: range.from === range.to ? range.from : currentFarmDate(),
  };
  const entry = canCreate && (!canRead || query.entry === 'new');
  const entryPage = entry && !canRead;
  const href = date.success
    ? '/expenses?' +
      new URLSearchParams({ from: range.from!, to: range.to!, q })
    : '/expenses';
  const header = (
    <PageHeader
      title={entryPage ? 'Record expense' : 'Expenses'}
      description={
        entryPage
          ? 'Enter the amount, payment method and date.'
          : 'Review posted expense entries and category totals by date, category and payment method.'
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
  const [categories, records] = await Promise.all([
    entry
      ? supabase.from('expense_categories').select('id,name').order('name')
      : null,
    canRead && range.valid
      ? readExpenseRange(supabase, range.from!, range.to!, q)
      : [],
  ]);
  const groups = new Map<string, string>();
  for (const row of records ?? [])
    groups.set(
      row.category,
      calculate(groups.get(row.category) ?? '0', row.amount ?? '0', 'add')!,
    );
  const totals = {
    data: [...groups].map(([category_name, total_amount]) => ({
      category_id: category_name,
      category_name,
      total_amount,
    })),
  };
  const history = { data: records };
  if (categories?.error || !records) {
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
            <form className="flex flex-wrap gap-2 items-end" method="get">
              <FormField>
                <DatePicker
                  label="From"
                  name="from"
                  defaultValue={range.from}
                  required
                />
              </FormField>
              <FormField>
                <DatePicker
                  label="Through"
                  name="to"
                  defaultValue={range.to}
                  required
                />
              </FormField>
              <FormFieldLabel>
                Category, payment method or remarks
                <Input name="q" maxLength={120} defaultValue={q} />
              </FormFieldLabel>
              <Button type="submit">Filter expenses</Button>
              <DatePresets />
            </form>
            {!date.success && (
              <FormFeedback tone="error">
                Choose a valid report date.
              </FormFeedback>
            )}
            {totals?.data &&
              (totals.data.length === 0 ? (
                <EmptyRecords>No expenses match these filters.</EmptyRecords>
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
                  Expense records · {records.length}
                </h3>
                <AdminTable aria-label="Expense records">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Category</th>
                      <th scope="col">Amount (₹)</th>
                      <th scope="col">Payment method</th>
                      <th scope="col">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history?.data?.map((row) => (
                      <tr key={row.id}>
                        <td>{row.expense_date}</td>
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
