import { AdminPanel } from '@/components/admin/admin-panel';
import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  CustomerForm,
  SalePaymentForm,
} from '@/components/admin/egg-sales-forms';
import {
  FeedSaleForm,
  FeedShedMovementForm,
} from '@/components/admin/feed-distribution-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Feed distribution' };
const reference = (id: string | null) => id?.slice(0, 8);

export default async function FeedDistributionPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Ffeed-distribution');
  const header = (
    <PageHeader
      title="Feed distribution"
      description="Move finished feed between the mill and sheds or record a customer sale."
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
  const can = (permission: string) => session.permissions.includes(permission);
  const canMove = can('feed.distribution.create');
  const readMovements = can('feed.distribution.read');
  const canSell = can('feed.sales.create');
  const readSales = can('feed.sales.read');
  const canPay = can('payments.create');
  const readFinance = can('receivables.read');
  const isAdmin = session.roles.some(({ code }) => code === 'admin');
  const canSeeStock = canMove || readMovements || canSell || readSales;
  if (!canSeeStock && !canPay && !readFinance)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const today = currentFarmDate();
  const [
    stock,
    formulas,
    sheds,
    movements,
    summary,
    customers,
    sales,
    openSales,
  ] = await Promise.all([
    canSeeStock
      ? supabase.from('finished_feed_stock').select('*').order('name')
      : null,
    canMove || canSell
      ? supabase.from('feed_formulas').select('id,name').order('name')
      : null,
    canMove ? supabase.from('sheds').select('id,name').order('name') : null,
    readMovements
      ? supabase
          .from('feed_shed_history')
          .select('*')
          .order('moved_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    readMovements
      ? supabase
          .from('feed_shed_summary')
          .select('*')
          .order('shed_name')
          .order('formula_name')
      : null,
    canSell ? supabase.from('customers').select('id,name').order('name') : null,
    readSales
      ? supabase
          .from('feed_sale_history')
          .select('*')
          .order('sold_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    canPay || readFinance
      ? supabase.rpc('get_feed_open_sales', { p_today: today })
      : null,
  ]);
  if (
    [
      stock,
      formulas,
      sheds,
      movements,
      summary,
      customers,
      sales,
      openSales,
    ].some((result) => result?.error)
  )
    return (
      <>
        {header}
        <p role="alert">
          Could not load feed distribution records. Reload to try again.
        </p>
      </>
    );

  const stockByFormula = new Map(
    stock?.data?.map(({ id, quantity_kg }) => [id, quantity_kg]),
  );
  const saleFormulas =
    formulas?.data?.map(({ id, name }) => ({
      id,
      name: `${name} · ${stockByFormula.get(id) ?? '0'} kg at mill`,
    })) ?? [];
  const paymentOptions =
    openSales?.data?.map((row) => ({
      id: row.id,
      name: `${row.customer_name} · ${row.sold_on} · #${reference(row.id)} · ₹${row.outstanding} due`,
    })) ?? [];

  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {stock?.data && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Available at the mill</h2>
            {stock.data.length ? (
              <ul>
                {stock.data.map((row) => (
                  <li key={row.id}>
                    {row.name} · {row.quantity_kg} kg
                  </li>
                ))}
              </ul>
            ) : (
              <p>No finished feed has been produced.</p>
            )}
          </AdminPanel>
        )}
        {canMove && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Transfer or return feed</h2>
            <FeedShedMovementForm
              formulas={formulas?.data ?? []}
              sheds={sheds?.data ?? []}
              today={today}
            />
          </AdminPanel>
        )}
        {summary?.data && movements?.data && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Shed feed movements</h2>
            <p>
              Transferred feed is treated as consumed unless unused feed is
              returned.
            </p>
            {summary.data.length ? (
              <ul>
                {summary.data.map((row) => (
                  <li key={`${row.shed_id}-${row.formula_id}`}>
                    {row.shed_name} · {row.formula_name} · {row.transferred_kg}{' '}
                    kg transferred · {row.returned_kg} kg returned ·{' '}
                    {row.net_transferred_kg} kg net transferred
                  </li>
                ))}
              </ul>
            ) : (
              <p>No shed feed movements recorded.</p>
            )}
            {!!movements.data.length && (
              <>
                <h3 className="text-sm font-semibold">Recent movements</h3>
                <ul>
                  {movements.data.map((row) => (
                    <li key={row.id}>
                      {row.moved_on} · {row.shed_name} · {row.formula_name} ·{' '}
                      {row.quantity_kg} kg ·{' '}
                      {row.direction === 'return'
                        ? 'Returned to mill'
                        : 'Transferred to shed'}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </AdminPanel>
        )}
        {canSell && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Record an external feed sale</h2>
            <FeedSaleForm
              formulas={saleFormulas}
              customers={customers?.data ?? []}
              today={today}
            />
          </AdminPanel>
        )}
        {sales?.data && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Recent feed sales</h2>
            {sales.data.length ? (
              <ul>
                {sales.data.map((row) => (
                  <li key={row.id}>
                    #{reference(row.id)} · {row.customer_name} · {row.sold_on} ·{' '}
                    {row.formula_name} · {row.quantity_kg} kg at ₹
                    {row.unit_price}/kg · ₹{row.total_amount} ·{' '}
                    {row.payment_terms} · Due {row.due_on}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No external feed sales recorded.</p>
            )}
          </AdminPanel>
        )}
        {(canPay || readFinance) && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Feed sale payments</h2>
            {canPay && <SalePaymentForm sales={paymentOptions} today={today} />}
            {readFinance && (
              <>
                {openSales?.data?.length ? (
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
                ) : (
                  <p>No open feed sales.</p>
                )}
                <Button asChild variant="outline"><Link
                  
                  href="/egg-sales#customer-receivables"
                >
                  All customer receivables
                </Link></Button>
              </>
            )}
          </AdminPanel>
        )}
        {isAdmin && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Customer setup</h2>
            <CustomerForm />
          </AdminPanel>
        )}
      </div>
    </>
  );
}
