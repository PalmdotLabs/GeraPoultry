import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { SectionLinks } from '@/components/admin/section-links';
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
        <FarmListRetry
          title="Could not load feed distribution records"
          message="Try loading these records again."
        />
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
        <SectionLinks
          sections={[
            !!stock?.data && { id: 'mill-stock', title: 'Mill stock' },
            canMove && { id: 'feed-transfer', title: 'Transfer or return' },
            !!summary?.data &&
              !!movements?.data && {
                id: 'feed-movements',
                title: 'Movement history',
              },
            canSell && { id: 'new-feed-sale', title: 'Record sale' },
            !!sales?.data && { id: 'feed-sales', title: 'Sales history' },
            (canPay || readFinance) && {
              id: 'feed-payments',
              title: 'Payments',
            },
            isAdmin && { id: 'customer-setup', title: 'Customer setup' },
          ]}
        />
        {stock?.data && (
          <AdminPanel id="mill-stock" aria-labelledby="mill-stock-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="mill-stock-label"
            >
              Available at the mill
            </h2>
            {stock.data.length ? (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {stock.data.map((row) => (
                  <li key={row.id}>
                    {row.name} · {row.quantity_kg} kg
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRecords>No finished feed has been produced.</EmptyRecords>
            )}
          </AdminPanel>
        )}
        {canMove && (
          <AdminPanel id="feed-transfer" aria-labelledby="feed-transfer-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="feed-transfer-label"
            >
              Transfer or return feed
            </h2>
            <FeedShedMovementForm
              formulas={formulas?.data ?? []}
              sheds={sheds?.data ?? []}
              today={today}
            />
          </AdminPanel>
        )}
        {summary?.data && movements?.data && (
          <AdminPanel
            id="feed-movements"
            aria-labelledby="feed-movements-label"
          >
            <h2
              className="text-lg font-semibold tracking-tight"
              id="feed-movements-label"
            >
              Shed feed movements
            </h2>
            <p>
              Transferred feed is treated as consumed unless unused feed is
              returned.
            </p>
            {summary.data.length ? (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {summary.data.map((row) => (
                  <li key={`${row.shed_id}-${row.formula_id}`}>
                    {row.shed_name} · {row.formula_name} · {row.transferred_kg}{' '}
                    kg transferred · {row.returned_kg} kg returned ·{' '}
                    {row.net_transferred_kg} kg net transferred
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRecords>No shed feed movements recorded.</EmptyRecords>
            )}
            {!!movements.data.length && (
              <>
                <h3 className="text-sm font-semibold">Recent movements</h3>
                <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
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
          <AdminPanel id="new-feed-sale" aria-labelledby="new-feed-sale-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="new-feed-sale-label"
            >
              Record an external feed sale
            </h2>
            <FeedSaleForm
              formulas={saleFormulas}
              customers={customers?.data ?? []}
              today={today}
            />
          </AdminPanel>
        )}
        {sales?.data && (
          <AdminPanel id="feed-sales" aria-labelledby="feed-sales-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="feed-sales-label"
            >
              Recent feed sales
            </h2>
            {sales.data.length ? (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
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
              <EmptyRecords>No external feed sales recorded.</EmptyRecords>
            )}
          </AdminPanel>
        )}
        {(canPay || readFinance) && (
          <AdminPanel id="feed-payments" aria-labelledby="feed-payments-label">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="feed-payments-label"
            >
              Feed sale payments
            </h2>
            {canPay && <SalePaymentForm sales={paymentOptions} today={today} />}
            {readFinance && (
              <>
                {openSales?.data?.length ? (
                  <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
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
                  <EmptyRecords>No open feed sales.</EmptyRecords>
                )}
                <Button asChild variant="outline">
                  <Link href="/egg-sales#customer-receivables">
                    All customer receivables
                  </Link>
                </Button>
              </>
            )}
          </AdminPanel>
        )}
        {isAdmin && (
          <AdminPanel
            id="customer-setup"
            aria-labelledby="customer-setup-label"
          >
            <h2
              className="text-lg font-semibold tracking-tight"
              id="customer-setup-label"
            >
              Customer setup
            </h2>
            <CustomerForm />
          </AdminPanel>
        )}
      </div>
    </>
  );
}
