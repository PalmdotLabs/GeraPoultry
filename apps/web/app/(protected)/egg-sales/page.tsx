import { EmptyRecords } from '@/components/admin/empty-records';
import { SectionLinks } from '@/components/admin/section-links';
import type { Metadata } from 'next';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  EggRecordPanel,
  EggRecordsUnavailable,
} from '@/components/admin/egg-record-panel';
import {
  CustomerForm,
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

export const metadata: Metadata = { title: 'Egg sales' };

const trayActivities = {
  good: 'Good return',
  damaged: 'Damaged return',
  adjustment: 'Adjustment',
};
const reference = (id: string | null) => id?.slice(0, 8);

export default async function EggSalesPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fegg-sales');
  const header = (
    <PageHeader
      title="Egg sales"
      description="Record sales, customer payments and tray activity."
    />
  );
  return (
    <>
      {header}
      {access.status === 'forbidden' ? (
        <AdminForbiddenState />
      ) : (
        <EggSalesContent access={access} />
      )}
    </>
  );
}

function EggSalesContent({ access }: { access: AuthenticatedSession }) {
  const { session, supabase } = access;
  const can = (code: string) => session.permissions.includes(code);
  const canSell = can('eggs.sales.create');
  const readSales = can('eggs.sales.read');
  const canPay = can('payments.create');
  const readFinance = can('receivables.read');
  const canReturn = can('trays.create');
  const readTrays = can('trays.read');
  const canPurchase = can('purchases.create');
  const readPurchases = can('purchases.read');
  const isAdmin = session.roles.some(({ code }) => code === 'admin');
  if (
    ![
      canSell,
      readSales,
      canPay,
      readFinance,
      canReturn,
      readTrays,
      canPurchase,
      readPurchases,
    ].some(Boolean)
  )
    return <AdminForbiddenState />;

  const today = currentFarmDate();
  return (
    <div className="grid min-w-0 gap-4">
      <SectionLinks
        sections={[
          canSell && { id: 'record-sale', title: 'Record sale' },
          readSales && { id: 'recent-sales', title: 'Sales history' },
          canPay && { id: 'record-payment', title: 'Record payment' },
          readFinance && { id: 'customer-receivables', title: 'Receivables' },
          (canReturn || readTrays) && {
            id: 'plastic-trays',
            title: 'Plastic trays',
          },
          (canPurchase || readPurchases || readTrays) && {
            id: 'paper-trays',
            title: 'Paper trays',
          },
          isAdmin && { id: 'customer-setup', title: 'Customer setup' },
        ]}
      />
      {canSell && (
        <EggRecordPanel headingId="record-sale" title="Record a sale">
          {saleForm(supabase, today)}
        </EggRecordPanel>
      )}
      {readSales && (
        <EggRecordPanel headingId="recent-sales" title="Recent egg sales">
          {recentSales(supabase)}
        </EggRecordPanel>
      )}
      {canPay && (
        <EggRecordPanel
          headingId="record-payment"
          title="Record a customer payment"
        >
          {paymentForm(supabase, today)}
        </EggRecordPanel>
      )}
      {readFinance && (
        <EggRecordPanel
          title="Customer receivables"
          headingId="customer-receivables"
        >
          {receivablesPanel(supabase, today)}
        </EggRecordPanel>
      )}
      {(canReturn || readTrays) && (
        <EggRecordPanel headingId="plastic-trays" title="Plastic trays">
          {plasticTrays(supabase, today, canReturn, readTrays, isAdmin)}
        </EggRecordPanel>
      )}
      {(canPurchase || readPurchases || readTrays) && (
        <EggRecordPanel headingId="paper-trays" title="Paper trays">
          {paperTrays(supabase, today, canPurchase, readPurchases, readTrays)}
        </EggRecordPanel>
      )}
      {isAdmin && (
        <EggRecordPanel headingId="customer-setup" title="Customer setup">
          <CustomerForm />
        </EggRecordPanel>
      )}
    </div>
  );
}

// Materialize the shared query builders once per server render.
const loadCustomers = cache((db: FarmDatabase) =>
  Promise.resolve(db.from('customers').select('id,name').order('name')),
);
const loadOpenSales = cache((db: FarmDatabase, today: string) =>
  Promise.resolve(db.rpc('get_customer_open_sales', { p_today: today })),
);

async function saleForm(db: FarmDatabase, today: string) {
  const [customers, grades] = await Promise.all([
    loadCustomers(db),
    db.rpc('get_egg_saleable_stock'),
  ]);
  if (customers.error || grades.error) return <EggRecordsUnavailable />;
  const gradeOptions = grades.data.map((row) => ({
    id: row.grade_id,
    name: `${row.grade_name} · ${row.available_eggs} sellable`,
  }));
  return (
    <EggSaleForm
      customers={customers.data}
      grades={gradeOptions}
      today={today}
    />
  );
}

async function recentSales(db: FarmDatabase) {
  const sales = await db
    .from('egg_sale_history')
    .select(
      'id,customer_name,sold_on,grade_name,egg_count,unit_price,total_amount,tray_count,tray_type,payment_terms,due_on',
    )
    .order('sold_on', { ascending: false })
    .order('id')
    .limit(50);
  if (sales.error) return <EggRecordsUnavailable />;
  return !sales.data.length ? (
    <EmptyRecords>No egg sales recorded.</EmptyRecords>
  ) : (
    <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
      {sales.data.map((row) => (
        <li key={row.id}>
          #{reference(row.id)} · {row.customer_name} · {row.sold_on} ·{' '}
          {row.grade_name} · {row.egg_count} eggs at ₹{row.unit_price}
          /egg · ₹{row.total_amount} · {row.tray_count} {row.tray_type} trays ·{' '}
          {row.payment_terms} · Due {row.due_on}
        </li>
      ))}
    </ul>
  );
}

async function paymentForm(db: FarmDatabase, today: string) {
  const openSales = await loadOpenSales(db, today);
  if (openSales.error) return <EggRecordsUnavailable />;
  const options = openSales.data.map((row) => ({
    id: row.id,
    name: `${row.customer_name} · ${row.sold_on} · #${reference(row.id)} · ₹${row.outstanding} due`,
  }));
  return <SalePaymentForm sales={options} today={today} />;
}

async function receivablesPanel(db: FarmDatabase, today: string) {
  const [receivables, openSales, payments] = await Promise.all([
    db.rpc('get_customer_receivable_totals', { p_today: today }),
    loadOpenSales(db, today),
    db
      .from('customer_payment_history')
      .select('id,customer_name,sale_id,paid_on,amount')
      .order('paid_on', { ascending: false })
      .order('id')
      .limit(50),
  ]);
  if (receivables.error || openSales.error || payments.error)
    return <EggRecordsUnavailable />;
  return (
    <>
      {!receivables?.data?.length ? (
        <EmptyRecords>No outstanding customer balances.</EmptyRecords>
      ) : (
        <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
          {receivables.data.map((row) => (
            <li key={row.customer_id}>
              {row.customer_name} · ₹{row.outstanding} outstanding · ₹
              {row.overdue_amount} overdue
            </li>
          ))}
        </ul>
      )}
      {!!openSales?.data?.length && (
        <>
          <h3 className="text-sm font-semibold">Open sales</h3>
          <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
            {openSales.data.map((row) => (
              <li key={row.id}>
                {row.customer_name} · #{reference(row.id)} · ₹{row.paid_amount}{' '}
                paid · ₹{row.outstanding} due {row.due_on}
                {row.overdue && ' · Overdue'}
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
  canReturn: boolean,
  readTrays: boolean,
  isAdmin: boolean,
) {
  const [customers, plastic, returns] = await Promise.all([
    canReturn ? loadCustomers(db) : null,
    readTrays ? db.rpc('get_plastic_tray_balances') : null,
    readTrays
      ? db
          .from('plastic_tray_history')
          .select('id,customer_name,recorded_on,kind,quantity')
          .order('recorded_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
  ]);
  if (customers?.error || plastic?.error || returns?.error)
    return <EggRecordsUnavailable />;
  return (
    <>
      {canReturn && (
        <PlasticTrayForm
          customers={customers?.data ?? []}
          canAdjust={isAdmin}
          today={today}
        />
      )}
      {plastic?.data &&
        (plastic.data.length ? (
          <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
            {plastic.data.map((row) => (
              <li key={row.customer_id}>
                {row.customer_name} · {row.issued} issued · {row.good} good
                returns · {row.damaged} damaged returns · {row.adjustments}{' '}
                adjusted · {row.outstanding} outstanding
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
      {canPurchase && (
        <PaperTrayPurchaseForm
          suppliers={suppliers?.data ?? []}
          today={today}
        />
      )}
      {paperPurchases?.data && (
        <>
          <h3 className="text-sm font-semibold">Recent paper tray purchases</h3>
          {paperPurchases.data.length ? (
            <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
              {paperPurchases.data.map((row) => (
                <li key={row.id}>
                  {row.supplier_name} · {row.purchased_on} · {row.quantity}{' '}
                  trays · ₹{row.purchase_cost}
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
                  {row.customer_name} · {row.sold_on} · {row.quantity} paper
                  trays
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
