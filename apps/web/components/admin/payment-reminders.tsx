import { dayLabel } from './format';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { AdminPanel } from './admin-panel';
import { FarmListRetry } from './farm-list-controls';
import {
  paymentReminders,
  readOpenSales,
  receivablesHref,
  reminderTotal,
  type DueFilter,
  type OpenSale,
  type SaleType,
} from '@/lib/server/payment-reminders';
import type { AuthenticatedSession } from '@/lib/server/session-context';

export async function DashboardPayments({
  access,
  today,
}: {
  access: AuthenticatedSession;
  today: string;
}) {
  if (!access.session.permissions.includes('receivables.read')) return null;
  const sales = await readOpenSales(access.supabase, today, 'all', true);
  return (
    <AdminPanel aria-labelledby="dashboard-payments">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="dashboard-payments" className="text-lg font-semibold">
          Payment reminders
        </h2>
        <Link
          href="/receivables"
          className="text-sm font-semibold text-primary hover:underline"
        >
          All receivables{' '}
          <ArrowUpRight className="inline size-4" aria-hidden="true" />
        </Link>
      </div>
      {sales === null ? (
        <FarmListRetry
          title="Could not load payment reminders"
          message="Reload to check balances."
        />
      ) : !sales.length ? (
        <p className="text-sm text-muted-foreground">
          No payments overdue or due today.
        </p>
      ) : (
        <ReminderLinks groups={paymentReminders(sales, today)} type="all" />
      )}
    </AdminPanel>
  );
}

export function ReminderLinks({
  groups,
  type,
  selected,
}: {
  groups: ReturnType<typeof paymentReminders>;
  type: SaleType;
  selected?: DueFilter;
}) {
  return (
    <nav aria-label="Payment reminders" className="grid gap-3 sm:grid-cols-2">
      {(['overdue', 'today'] as const).map((due) => {
        const rows = groups[due];
        const active = selected === due;
        return (
          <Link
            key={due}
            href={receivablesHref(type, due)}
            aria-current={active ? 'page' : undefined}
            data-tone={due === 'overdue' && rows.length ? 'clay' : 'gold'}
            className="grid min-w-0 content-start gap-1 rounded-xl border p-4 text-sm wrap-anywhere hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-muted"
          >
            <span className="flex items-center justify-between gap-2 font-semibold text-[var(--tone-ink)]">
              {due === 'today' ? 'Due today' : 'Overdue'} · {rows.length}{' '}
              {rows.length === 1 ? 'sale' : 'sales'}
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
            </span>
            <strong className="text-xl tabular-nums">
              {reminderTotal(rows)}
            </strong>
            {!selected && rows.length > 0 && <FirstReminder sale={rows[0]} />}
          </Link>
        );
      })}
    </nav>
  );
}

function FirstReminder({ sale }: { sale: OpenSale }) {
  return (
    <span className="text-muted-foreground">
      {sale.overdue ? 'Oldest overdue' : 'Due today'} · {sale.customer_name} ·{' '}
      {sale.kind === 'egg' ? 'Egg' : 'Feed'} sale · ₹{sale.outstanding} due{' '}
      <time dateTime={sale.due_on}>{dayLabel(sale.due_on)}</time>
    </span>
  );
}
