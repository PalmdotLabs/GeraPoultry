import { ReportDownload } from '@/components/admin/report-download';
import { dayLabel } from './format';
import Link from 'next/link';
import { trays } from '@/lib/operations';
import { ReminderLinks } from './payment-reminders';
import {
  readOpenSales,
  paymentReminders,
  ageing,
  reminderTotal,
  receivablesHref,
  type DueFilter,
  type SaleType,
} from '@/lib/server/payment-reminders';
import { WorkspaceOverlay } from './workspace-overlay';
import { AdminTable } from '@/components/admin/admin-table';
import { EmptyRecords } from '@/components/admin/empty-records';
import { SetupRequired, WorkspaceAction } from './workspace-actions';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  EggRecordPanel,
  EggRecordsUnavailable,
} from '@/components/admin/egg-record-panel';
import {
  EggSaleForm,
  SalePaymentForm,
  PlasticTrayForm,
  PaperTrayPurchaseForm,
} from '@/components/admin/egg-sales-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import {
  getCookieSession,
  type AuthenticatedSession,
} from '@/lib/server/session-context';

type FarmDatabase = AuthenticatedSession['supabase'];

const trayActivities = {
  good: 'Good return',
  damaged: 'Damaged return',
  adjustment: 'Adjustment',
};
const reference = (id: string | null) => id?.slice(0, 8);

const views = {
  sales: {
    href: '/egg-sales',
    title: 'Egg sales',
    description: 'Review sales and record eggs dispatched to customers.',
  },
  finance: {
    href: '/receivables',
    title: 'Receivables',
    description:
      'Review open sales, due balances and payments for eggs and feed.',
  },
  trays: {
    href: '/tray-ledger',
    title: 'Tray ledger',
    description:
      'Track plastic tray balances, returns and paper tray dispatches.',
  },
  purchases: {
    href: '/paper-tray-purchases',
    title: 'Paper tray purchases',
    description: 'Receive paper trays and review purchase records.',
  },
} as const;

export async function EggWorkspace({
  view,
  searchParams,
}: {
  view: keyof typeof views;
  searchParams: Promise<{
    entry?: string;
    sale?: string;
    type?: string;
    due?: string;
    customer?: string;
  }>;
}) {
  const [access, query] = await Promise.all([getCookieSession(), searchParams]);
  const { href, title, description } = views[view];
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(href)}`);
  if (access.status === 'forbidden')
    return (
      <>
        <PageHeader title={title} description={description} />
        <AdminForbiddenState />
      </>
    );
  const { session, supabase } = access;
  const can = (code: string) => session.permissions.includes(code);
  const isAdmin = session.roles.some(({ code }) => code === 'admin');
  const today = currentFarmDate();
  const { read, create, action } = {
    sales: {
      read: can('eggs.sales.read'),
      create: can('eggs.sales.create'),
      action: 'Record egg sale',
    },
    finance: {
      read: can('receivables.read'),
      create: can('payments.create'),
      action: 'Record payment',
    },
    trays: {
      read: can('trays.read'),
      create: can('trays.create'),
      action: 'Record plastic tray return',
    },
    purchases: {
      read: can('purchases.read'),
      create: can('purchases.create'),
      action: 'Record paper tray purchase',
    },
  }[view];
  const entry = create && (!read || query.entry === 'new');
  const contextualEntry = read && (view === 'finance' || view === 'trays');
  const entryPage = entry && !contextualEntry;
  const filter =
    query.type === 'egg' || query.type === 'feed' ? query.type : 'all';
  const due =
    read && (query.due === 'overdue' || query.due === 'today')
      ? query.due
      : 'all';
  const listHref = view === 'finance' ? receivablesHref(filter, due) : href;
  const newHref = `${listHref}${listHref.includes('?') ? '&' : '?'}entry=new`;

  const actions = (
    <>
      {!entryPage && read && view !== 'purchases' && (
        <ReportDownload
          path={views[view].href}
          filters={view === 'finance' ? { type: filter, due } : undefined}
        />
      )}
      {entryPage && read && (
        <WorkspaceAction href={listHref}>
          Back to {title.toLowerCase()}
        </WorkspaceAction>
      )}
      {!entryPage && create && (
        <WorkspaceAction
          href={newHref}
          id={
            view === 'finance'
              ? 'new-payment'
              : view === 'trays'
                ? 'new-tray-return'
                : undefined
          }
          scroll={!contextualEntry}
          primary
        >
          {action}
        </WorkspaceAction>
      )}
      {view === 'sales' &&
        (can('payments.create') || can('receivables.read')) && (
          <WorkspaceAction href="/receivables?type=egg">
            Egg receivables
          </WorkspaceAction>
        )}
      {view === 'trays' &&
        !entryPage &&
        (can('purchases.read') || can('purchases.create')) && (
          <WorkspaceAction href="/paper-tray-purchases">
            Paper tray purchases
          </WorkspaceAction>
        )}
    </>
  );
  return (
    <>
      <PageHeader
        title={entryPage ? action : title}
        description={description}
        actions={actions}
      />
      {!read && !create ? (
        <AdminForbiddenState />
      ) : view === 'sales' ? (
        <EggRecordPanel
          headingId={entry ? 'record-sale' : 'recent-sales'}
          title={entry ? 'Sale details' : 'Recent egg sales'}
        >
          {entry
            ? saleForm(supabase, today, isAdmin, read)
            : recentSales(supabase)}
        </EggRecordPanel>
      ) : view === 'finance' ? (
        <>
          {read && (
            <nav aria-label="Sale type" className="flex flex-wrap gap-2">
              <WorkspaceAction
                primary={filter === 'all'}
                href={receivablesHref('all', due)}
              >
                All sales
              </WorkspaceAction>
              <WorkspaceAction
                primary={filter === 'egg'}
                href={receivablesHref('egg', due)}
              >
                Egg sales
              </WorkspaceAction>
              <WorkspaceAction
                primary={filter === 'feed'}
                href={receivablesHref('feed', due)}
              >
                Feed sales
              </WorkspaceAction>
            </nav>
          )}
          {read ? (
            <EggRecordPanel
              headingId="customer-receivables"
              title="Customer receivables"
            >
              {receivablesPanel(supabase, today, filter, create, due)}
            </EggRecordPanel>
          ) : (
            <EggRecordPanel headingId="record-payment" title="Payment details">
              {paymentForm(supabase, today, filter, due, query.sale)}
            </EggRecordPanel>
          )}
          {contextualEntry && create && (
            <WorkspaceOverlay
              title={action}
              panel
              active={entry}
              closeHref={listHref}
              focusId={query.sale ? `payment-${query.sale}` : 'new-payment'}
              fallbackFocusId="new-payment"
            >
              {entry && paymentForm(supabase, today, filter, due, query.sale)}
            </WorkspaceOverlay>
          )}
        </>
      ) : view === 'trays' ? (
        <>
          <EggRecordPanel
            headingId="plastic-trays"
            title={
              read ? 'Plastic tray balances' : 'Return or adjustment details'
            }
          >
            {plasticTrays(supabase, today, {
              entry: entryPage,
              read,
              isAdmin,
              customer: query.customer,
              showActions: create,
            })}
          </EggRecordPanel>
          {read && (
            <EggRecordPanel
              headingId="paper-trays"
              title="Paper tray dispatches"
            >
              {paperTrays(supabase, today, false, false, true, isAdmin)}
            </EggRecordPanel>
          )}
          {contextualEntry && create && (
            <WorkspaceOverlay
              title={action}
              panel
              active={entry}
              closeHref={listHref}
              focusId={
                query.customer
                  ? `tray-return-${query.customer}`
                  : 'new-tray-return'
              }
              fallbackFocusId="new-tray-return"
            >
              {entry &&
                plasticTrays(supabase, today, {
                  entry: true,
                  read: true,
                  isAdmin,
                  customer: query.customer,
                })}
            </WorkspaceOverlay>
          )}
        </>
      ) : (
        <EggRecordPanel
          headingId="paper-trays"
          title={entry ? 'Purchase details' : 'Purchase history'}
        >
          {paperTrays(supabase, today, entry, !entry && read, false, isAdmin)}
        </EggRecordPanel>
      )}
    </>
  );
}

// Materialize the shared query builders once per server render.
const loadCustomers = cache((db: FarmDatabase) =>
  Promise.resolve(db.from('customers').select('id,name').order('name')),
);
const loadTrayBalances = cache((db: FarmDatabase) =>
  Promise.resolve(db.rpc('get_plastic_tray_balances')),
);
async function saleForm(
  db: FarmDatabase,
  today: string,
  canManage: boolean,
  read: boolean,
) {
  const [prices, customers, grades] = await Promise.all([
    read
      ? db
          .from('egg_sale_history')
          .select('customer_name,grade_name,unit_price,sold_on')
          .order('sold_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    loadCustomers(db),
    db.rpc('get_egg_saleable_stock'),
  ]);
  if (customers.error || grades.error) return <EggRecordsUnavailable />;
  if (!customers.data.length && !canManage)
    return (
      <SetupRequired
        canManage={canManage}
        links={[{ href: '/settings/customers', label: 'Manage customers' }]}
      >
        Add a customer before recording a sale.
      </SetupRequired>
    );
  const gradeOptions = grades.data.map((row) => ({
    id: row.grade_id,
    available: row.available_eggs,
    gradeName: row.grade_name,
    name: `${row.grade_name} · ${row.available_eggs} sellable`,
  }));
  return (
    <EggSaleForm
      customers={customers.data}
      grades={gradeOptions}
      recent={prices?.data ?? []}
      canManage={canManage}
      today={today}
    />
  );
}

async function recentSales(db: FarmDatabase) {
  const sales = await db
    .from('egg_sale_history')
    .select(
      'id,customer_name,sold_on,grade_name,egg_count,unit_price,total_amount,plastic_tray_count,paper_tray_count,payment_terms,due_on',
    )
    .order('sold_on', { ascending: false })
    .order('id')
    .limit(50);
  if (sales.error) return <EggRecordsUnavailable />;
  return !sales.data.length ? (
    <EmptyRecords>No egg sales recorded.</EmptyRecords>
  ) : (
    <AdminTable aria-label="Recent egg sales">
      <thead>
        <tr>
          <th scope="col">Customer</th>
          <th scope="col">Sale date</th>
          <th scope="col">Eggs</th>
          <th scope="col">Amount (₹)</th>
          <th scope="col">Trays</th>
          <th scope="col">Terms</th>
        </tr>
      </thead>
      <tbody>
        {sales.data.map((row) => (
          <tr key={row.id}>
            <td>
              <strong>{row.customer_name}</strong>
              <div className="text-xs text-muted-foreground">
                #{reference(row.id)}
              </div>
            </td>
            <td>{row.sold_on}</td>
            <td>
              {row.egg_count} eggs · {row.grade_name}
              <div>{trays(row.egg_count)}</div>
              <div className="text-xs text-muted-foreground">
                ₹{row.unit_price} per egg
              </div>
            </td>
            <td className="tabular-nums">{row.total_amount}</td>
            <td>
              {[
                row.plastic_tray_count > 0 &&
                  `${row.plastic_tray_count} plastic`,
                row.paper_tray_count > 0 && `${row.paper_tray_count} paper`,
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
            </td>
            <td>
              {row.payment_terms}
              <div className="text-xs text-muted-foreground">
                Due {dayLabel(row.due_on)}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </AdminTable>
  );
}

async function paymentForm(
  db: FarmDatabase,
  today: string,
  filter: SaleType,
  due: DueFilter,
  sale?: string,
) {
  const openSales = await readOpenSales(db, today, filter);
  if (!openSales) return <EggRecordsUnavailable />;
  const matching =
    due === 'all' ? openSales : paymentReminders(openSales, today)[due];
  if (due !== 'all' && !matching.length)
    return (
      <EmptyRecords>
        No open sales match these reminders. Choose “Show all due dates” to see
        other sales.
      </EmptyRecords>
    );
  const options = matching.map((row) => ({
    id: row.id,
    name: `${row.customer_name} · ${row.kind === 'egg' ? 'Egg' : 'Feed'} · ${row.sold_on} · #${reference(row.id)}`,
    paid: row.paid_amount,
    total: row.total_amount,
    due: row.due_on,
    outstanding: row.outstanding,
  }));
  if (sale && !options.some(({ id }) => id === sale))
    return (
      <EmptyRecords>
        This sale is settled, unavailable or outside the selected filters.
      </EmptyRecords>
    );
  return <SalePaymentForm sales={options} today={today} selectedSale={sale} />;
}

async function receivablesPanel(
  db: FarmDatabase,
  today: string,
  filter: SaleType,
  canPay: boolean,
  due: DueFilter,
) {
  const [receivables, openSales, payments] = await Promise.all([
    filter === 'all' && due === 'all'
      ? db.rpc('get_customer_receivable_totals', { p_today: today })
      : null,
    readOpenSales(db, today, filter),
    filter === 'all' && due === 'all'
      ? db
          .from('customer_payment_history')
          .select('id,customer_name,sale_id,paid_on,amount,remarks')
          .order('paid_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
  ]);
  if (receivables?.error || !openSales || payments?.error)
    return <EggRecordsUnavailable />;
  const groups = paymentReminders(openSales, today);
  const visibleSales = due === 'all' ? openSales : groups[due];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Payment reminders</h3>
        {due !== 'all' && (
          <WorkspaceAction href={receivablesHref(filter, 'all')}>
            Show all due dates
          </WorkspaceAction>
        )}
      </div>
      <ReminderLinks groups={groups} type={filter} selected={due} />
      {due !== 'today' && groups.overdue.length > 0 && (
        <dl
          aria-label="Overdue by age"
          className="grid grid-cols-3 gap-2 text-sm"
        >
          {ageing(groups.overdue, today).map(({ label, rows }) => (
            <div key={label} className="rounded-lg bg-muted p-3 wrap-anywhere">
              <dt>{label}</dt>
              <dd className="font-semibold">{reminderTotal(rows)}</dd>
            </div>
          ))}
        </dl>
      )}
      {filter === 'all' &&
        due === 'all' &&
        (!receivables?.data?.length ? (
          <EmptyRecords>No outstanding customer balances.</EmptyRecords>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {receivables.data.map((row) => (
              <li key={row.customer_id} className="metric-tile">
                <h3 className="text-sm font-semibold">
                  <Link
                    className="text-primary underline"
                    href={'/reports/sales?customer=' + row.customer_id}
                  >
                    {row.customer_name} · Sales and payments
                  </Link>
                </h3>
                <dl className="mt-1 flex flex-wrap gap-3">
                  <div>
                    <dt className="text-xs">Outstanding</dt>
                    <dd className="font-semibold tabular-nums">
                      ₹{row.outstanding}
                    </dd>
                  </div>
                  <div data-tone="clay" className="text-[var(--tone-ink)]">
                    <dt className="text-xs">Overdue</dt>
                    <dd className="font-semibold tabular-nums">
                      ₹{row.overdue_amount}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        ))}
      {due !== 'all' && !visibleSales.length && (
        <EmptyRecords>
          {due === 'today' ? 'No payments due today.' : 'No overdue payments.'}
        </EmptyRecords>
      )}
      {!openSales.length && due === 'all' && filter !== 'all' && (
        <EmptyRecords>No open {filter} sales.</EmptyRecords>
      )}
      {!!visibleSales.length && (
        <>
          <h3 className="text-sm font-semibold">
            {due === 'today'
              ? 'Payments due today'
              : due === 'overdue'
                ? 'Overdue payments'
                : 'Open sales'}
          </h3>
          <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
            {visibleSales.map((row) => (
              <li key={row.id}>
                <strong>{row.customer_name}</strong> ·{' '}
                {row.kind === 'egg' ? 'Egg' : 'Feed'} sale #{reference(row.id)}
                <p>
                  Sold {dayLabel(row.sold_on)} · ₹{row.total_amount} total · ₹
                  {row.paid_amount} paid · <strong>₹{row.outstanding}</strong>{' '}
                  due <time dateTime={row.due_on}>{dayLabel(row.due_on)}</time>
                  {row.overdue ? (
                    <span className="font-semibold text-destructive">
                      {' '}
                      · Overdue ·{' '}
                      {Math.round(
                        (Date.parse(today) - Date.parse(row.due_on)) / 86400000,
                      )}{' '}
                      {Math.round(
                        (Date.parse(today) - Date.parse(row.due_on)) / 86400000,
                      ) === 1
                        ? 'day'
                        : 'days'}
                    </span>
                  ) : (
                    row.due_on === today && (
                      <span className="font-semibold"> · Due today</span>
                    )
                  )}
                </p>
                {canPay && (
                  <div className="mt-1">
                    <WorkspaceAction
                      href={receivablesHref(filter, due, row.id)}
                      scroll={false}
                      id={`payment-${row.id}`}
                    >
                      Record payment
                    </WorkspaceAction>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {!!payments?.data?.length && (
        <>
          <h3 className="text-sm font-semibold">Recent payments</h3>
          <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
            {payments.data.map((row) => (
              <li key={row.id}>
                {row.customer_name} · #{reference(row.sale_id)} · {row.paid_on}{' '}
                · ₹{row.amount}
                {row.remarks && (
                  <p className="text-muted-foreground whitespace-pre-wrap">
                    {row.remarks}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

async function plasticTrays(
  db: FarmDatabase,
  today: string,
  {
    entry,
    read,
    isAdmin,
    customer,
    showActions = false,
  }: {
    entry: boolean;
    read: boolean;
    isAdmin: boolean;
    customer?: string;
    showActions?: boolean;
  },
) {
  const [customers, plastic, returns] = await Promise.all([
    entry ? loadCustomers(db) : null,
    read ? loadTrayBalances(db) : null,
    read && !entry
      ? db
          .from('plastic_tray_history')
          .select('id,customer_name,recorded_on,kind,quantity')
          .order('recorded_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
  ]);
  if (customers?.error || (!entry && plastic?.error) || returns?.error)
    return <EggRecordsUnavailable />;
  return (
    <>
      {entry && (
        <PlasticTrayForm
          customers={customers?.data ?? []}
          canAdjust={isAdmin}
          balances={plastic?.data ?? undefined}
          selectedCustomer={
            customers?.data?.some(({ id }) => id === customer)
              ? customer
              : undefined
          }
          today={today}
        />
      )}
      {!entry &&
        plastic?.data &&
        (plastic.data.length ? (
          <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
            {plastic.data.map((row) => (
              <li key={row.customer_id}>
                <Link
                  className="font-semibold text-primary underline"
                  href={'/reports/trays?customer=' + row.customer_id}
                >
                  {row.customer_name} · History
                </Link>{' '}
                · {row.issued} issued · {row.good} good returns · {row.damaged}{' '}
                damaged returns · {row.adjustments} adjusted · {row.outstanding}{' '}
                outstanding
                {showActions && Number(row.outstanding) > 0 && (
                  <div className="mt-1">
                    <WorkspaceAction
                      href={`/tray-ledger?entry=new&customer=${row.customer_id}`}
                      scroll={false}
                      id={`tray-return-${row.customer_id}`}
                    >
                      Record return
                    </WorkspaceAction>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyRecords>No plastic trays have been issued.</EmptyRecords>
        ))}
      {!!returns?.data?.length && (
        <>
          <h3 className="text-sm font-semibold">Recent tray activity</h3>
          <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
            {returns.data.map((row) => (
              <li key={row.id}>
                {row.customer_name} · {row.recorded_on} ·{' '}
                {trayActivities[row.kind as keyof typeof trayActivities]} ·{' '}
                {row.quantity}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

async function paperTrays(
  db: FarmDatabase,
  today: string,
  canPurchase: boolean,
  readPurchases: boolean,
  readTrays: boolean,
  canManage: boolean,
) {
  const [suppliers, paperPurchases, dispatches] = await Promise.all([
    canPurchase ? db.from('suppliers').select('id,name').order('name') : null,
    readPurchases
      ? db
          .from('paper_tray_purchase_history')
          .select('id,supplier_name,purchased_on,quantity,purchase_cost')
          .order('purchased_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    readTrays ? db.rpc('get_paper_tray_dispatches') : null,
  ]);
  if (suppliers?.error || paperPurchases?.error || dispatches?.error)
    return <EggRecordsUnavailable />;
  return (
    <>
      {canPurchase &&
        (suppliers?.data?.length ? (
          <PaperTrayPurchaseForm
            suppliers={suppliers?.data ?? []}
            today={today}
          />
        ) : (
          <SetupRequired
            canManage={canManage}
            links={[{ href: '/settings/suppliers', label: 'Manage suppliers' }]}
          >
            Add a supplier before recording a paper tray purchase.
          </SetupRequired>
        ))}
      {paperPurchases?.data && (
        <>
          <h3 className="text-sm font-semibold">Recent paper tray purchases</h3>
          {paperPurchases.data.length ? (
            <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
              {paperPurchases.data.map((row) => (
                <li key={row.id}>
                  {row.supplier_name} · {dayLabel(row.purchased_on)} ·{' '}
                  {row.quantity} trays · ₹{row.purchase_cost}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyRecords>No paper tray purchases recorded.</EmptyRecords>
          )}
        </>
      )}
      {dispatches?.data && (
        <>
          <h3 className="text-sm font-semibold">
            Recent paper tray dispatches
          </h3>
          {dispatches.data.length ? (
            <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
              {dispatches.data.map((row) => (
                <li key={row.sale_id}>
                  {row.customer_name} · {dayLabel(row.sold_on)} · {row.quantity}{' '}
                  paper trays
                </li>
              ))}
            </ul>
          ) : (
            <EmptyRecords>No paper trays dispatched.</EmptyRecords>
          )}
        </>
      )}
    </>
  );
}
