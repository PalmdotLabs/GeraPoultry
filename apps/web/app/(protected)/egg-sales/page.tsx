import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  CustomerForm,
  EggSaleForm,
  SalePaymentForm,
  PlasticTrayForm,
  PaperTrayPurchaseForm,
} from '@/components/admin/egg-sales-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Egg sales | Fieldbook' };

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
  if (access.status === 'forbidden')
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  const { supabase, session } = access;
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
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const today = currentFarmDate();
  const [
    customers,
    grades,
    sales,
    openSales,
    receivables,
    payments,
    plastic,
    returns,
    dispatches,
    suppliers,
    paperPurchases,
  ] = await Promise.all([
    canSell || canReturn
      ? supabase.from('customers').select('id,name').order('name')
      : null,
    canSell || readSales ? supabase.rpc('get_egg_saleable_stock') : null,
    readSales
      ? supabase
          .from('egg_sale_history')
          .select('*')
          .order('sold_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    canPay || readFinance
      ? supabase.rpc('get_customer_open_sales', { p_today: today })
      : null,
    readFinance
      ? supabase.rpc('get_customer_receivable_totals', { p_today: today })
      : null,
    readFinance
      ? supabase
          .from('customer_payment_history')
          .select('*')
          .order('paid_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    readTrays ? supabase.rpc('get_plastic_tray_balances') : null,
    readTrays
      ? supabase
          .from('plastic_tray_history')
          .select('*')
          .order('recorded_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    readTrays ? supabase.rpc('get_paper_tray_dispatches') : null,
    canPurchase
      ? supabase.from('suppliers').select('id,name').order('name')
      : null,
    readPurchases
      ? supabase
          .from('paper_tray_purchase_history')
          .select('*')
          .order('purchased_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
  ]);
  const messages = [
    customers,
    grades,
    sales,
    openSales,
    receivables,
    payments,
    plastic,
    returns,
    dispatches,
    suppliers,
    paperPurchases,
  ];
  if (messages.some((result) => result?.error))
    return (
      <>
        {header}
        <p role="alert">
          Could not load egg sales records. Reload to try again.
        </p>
      </>
    );

  const customerOptions = customers?.data ?? [];
  const gradeOptions =
    grades?.data?.map((row) => ({
      id: row.grade_id,
      name: `${row.grade_name} · ${row.available_eggs} sellable`,
    })) ?? [];
  const paymentOptions =
    openSales?.data?.map((row) => ({
      id: row.id,
      name: `${row.customer_name} · ${row.sold_on} · #${reference(row.id)} · ₹${row.outstanding} due`,
    })) ?? [];

  return (
    <>
      {header}
      <div className="admin-detail-stack">
        {canSell && (
          <section className="admin-panel admin-form-panel">
            <h2>Record a sale</h2>
            <EggSaleForm
              customers={customerOptions}
              grades={gradeOptions}
              today={today}
            />
          </section>
        )}
        {sales?.data && (
          <section className="admin-panel admin-form-panel">
            <h2>Recent egg sales</h2>
            {!sales.data.length ? (
              <p>No egg sales recorded.</p>
            ) : (
              <ul>
                {sales.data.map((row) => (
                  <li key={row.id}>
                    #{reference(row.id)} · {row.customer_name} · {row.sold_on} ·{' '}
                    {row.grade_name} · {row.egg_count} eggs at ₹{row.unit_price}
                    /egg · ₹{row.total_amount} · {row.tray_count}{' '}
                    {row.tray_type} trays · {row.payment_terms} · Due{' '}
                    {row.due_on}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {canPay && (
          <section className="admin-panel admin-form-panel">
            <h2>Record a customer payment</h2>
            <SalePaymentForm sales={paymentOptions} today={today} />
          </section>
        )}
        {readFinance && (
          <section className="admin-panel admin-form-panel">
            <h2 id="customer-receivables">Customer receivables</h2>
            {!receivables?.data?.length ? (
              <p>No outstanding customer balances.</p>
            ) : (
              <ul>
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
                <h3>Open sales</h3>
                <ul>
                  {openSales.data.map((row) => (
                    <li key={row.id}>
                      {row.customer_name} · #{reference(row.id)} · ₹
                      {row.paid_amount} paid · ₹{row.outstanding} due{' '}
                      {row.due_on}
                      {row.overdue && ' · Overdue'}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!!payments?.data?.length && (
              <>
                <h3>Recent payments</h3>
                <ul>
                  {payments.data.map((row) => (
                    <li key={row.id}>
                      {row.customer_name} · #{reference(row.sale_id)} ·{' '}
                      {row.paid_on} · ₹{row.amount}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
        {(canReturn || readTrays) && (
          <section className="admin-panel admin-form-panel">
            <h2>Plastic trays</h2>
            {canReturn && (
              <PlasticTrayForm
                customers={customerOptions}
                canAdjust={isAdmin}
                today={today}
              />
            )}
            {plastic?.data &&
              (plastic.data.length ? (
                <ul>
                  {plastic.data.map((row) => (
                    <li key={row.customer_id}>
                      {row.customer_name} · {row.issued} issued · {row.good}{' '}
                      good returns · {row.damaged} damaged returns ·{' '}
                      {row.adjustments} adjusted · {row.outstanding} outstanding
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No plastic trays have been issued.</p>
              ))}
            {!!returns?.data?.length && (
              <>
                <h3>Recent tray activity</h3>
                <ul>
                  {returns.data.map((row) => (
                    <li key={row.id}>
                      {row.customer_name} · {row.recorded_on} ·{' '}
                      {trayActivities[row.kind as keyof typeof trayActivities]}{' '}
                      · {row.quantity}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
        {(canPurchase || readPurchases || readTrays) && (
          <section className="admin-panel admin-form-panel">
            <h2>Paper trays</h2>
            {canPurchase && (
              <PaperTrayPurchaseForm
                suppliers={suppliers?.data ?? []}
                today={today}
              />
            )}
            {paperPurchases?.data && (
              <>
                <h3>Recent paper tray purchases</h3>
                {paperPurchases.data.length ? (
                  <ul>
                    {paperPurchases.data.map((row) => (
                      <li key={row.id}>
                        {row.supplier_name} · {row.purchased_on} ·{' '}
                        {row.quantity} trays · ₹{row.purchase_cost}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No paper tray purchases recorded.</p>
                )}
              </>
            )}
            {dispatches?.data && (
              <>
                <h3>Recent paper tray dispatches</h3>
                {dispatches.data.length ? (
                  <ul>
                    {dispatches.data.map((row) => (
                      <li key={row.sale_id}>
                        {row.customer_name} · {row.sold_on} · {row.quantity}{' '}
                        paper trays
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No paper trays dispatched.</p>
                )}
              </>
            )}
          </section>
        )}
        {isAdmin && (
          <section className="admin-panel admin-form-panel">
            <h2>Customer setup</h2>
            <CustomerForm />
          </section>
        )}
      </div>
    </>
  );
}
