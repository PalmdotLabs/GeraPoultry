import { AdminPanel } from '@/components/admin/admin-panel';
import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { spendingReportSchema } from '@poultry/validation';
import { AdminLoadingState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { reportLinks } from '@/lib/report-links';
import { currentFarmDate } from '@/lib/server/report-date';
import {
  getCookieSession,
  type AuthenticatedSession,
} from '@/lib/server/session-context';
import { spendingQuery } from '@/lib/server/spending-report';

export const metadata: Metadata = { title: 'Dashboard' };

function Insight({
  title,
  value,
  detail,
  href,
  linkLabel,
}: {
  title: string;
  value?: ReactNode;
  detail: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <AdminPanel >
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {value !== undefined && <p className="text-3xl font-semibold tracking-tight tabular-nums">{value}</p>}
      <p className="text-sm text-muted-foreground">{detail}</p>
      <Link className="font-medium text-primary underline underline-offset-4 hover:text-foreground" href={href}>
        {linkLabel}
      </Link>
    </AdminPanel>
  );
}

const quantity = new Intl.NumberFormat('en-IN');

export default async function DashboardPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fdashboard');
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.includes('admin.access')
  ) {
    return null;
  }

  const { permissions } = access.session;
  const canReadReports = reportLinks.some(
    (link) =>
      link.any.some((code) => permissions.includes(code)) &&
      (link.also?.every((code) => permissions.includes(code)) ?? true),
  );

  const today = currentFarmDate();
  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'long',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(today));

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Farm and feed mill insights · ${dateLabel}`}
        actions={
          canReadReports && (
            <Button asChild variant="outline"><Link  href="/reports">
              View reports
            </Link></Button>
          )
        }
      />
      <Suspense
        fallback={<AdminLoadingState title="Loading dashboard insights" />}
      >
        <DashboardInsights access={access} today={today} />
      </Suspense>
    </>
  );
}

async function DashboardInsights({
  access: {
    session: { permissions },
    supabase,
  },
  today,
}: {
  access: AuthenticatedSession;
  today: string;
}) {
  const canReadProduction =
    permissions.includes('eggs.collection.read') &&
    permissions.includes('farm.setup.read');
  const canReadStock = permissions.includes('eggs.stock.read');
  const canReadFeed = permissions.includes('feed.production.read');
  const canReadPurchases = permissions.includes('purchases.read');
  const canReadExpenses = permissions.includes('expenses.read');
  const canReadSpending = canReadPurchases || canReadExpenses;
  const from = `${today.slice(0, 7)}-01`;
  const [production, stock, latestBatch, spending] = await Promise.all([
    canReadProduction
      ? supabase.rpc(
          'get_daily_egg_production',
          { p_collection_date: today },
          { count: 'exact' },
        )
      : null,
    canReadStock
      ? supabase.rpc('get_egg_storage_stock', {}, { count: 'exact' })
      : null,
    canReadFeed
      ? supabase
          .from('feed_batch_history')
          .select('name,produced_on,produced_kg')
          .order('produced_on', { ascending: false })
          .order('id')
          .limit(1)
          .maybeSingle()
      : null,
    canReadSpending
      ? supabase
          .rpc('get_spending_report', {
            p_from: from,
            p_to: today,
            p_category: '',
            p_offset: 0,
          })
          .single()
      : null,
  ]);

  const productionRows =
    production?.data?.length === production?.count ? production?.data : null;
  const stockRows = stock?.data?.length === stock?.count ? stock?.data : null;
  const stockTotals = stockRows?.reduce(
    (totals, row) => {
      if (row.location === 'available')
        totals.available += BigInt(row.stock_count);
      if (row.location === 'cold') totals.cold += BigInt(row.stock_count);
      return totals;
    },
    { available: 0n, cold: 0n },
  );
  const spendingSummary = spending?.data
    ? spendingReportSchema.safeParse(spending.data)
    : null;
  const spendingLabel =
    canReadPurchases && canReadExpenses
      ? 'Purchases and expenses'
      : canReadPurchases
        ? 'Purchases'
        : 'Expenses';

  return (
    <>
      {canReadProduction || canReadStock || canReadFeed || canReadSpending ? (
        <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-stretch gap-4">
          {canReadProduction && (
            <Insight
              title="Egg production today"
              value={
                productionRows?.length
                  ? quantity.format(
                      productionRows.reduce(
                        (total, row) => total + BigInt(row.total_egg_count),
                        0n,
                      ),
                    )
                  : undefined
              }
              detail={
                !productionRows
                  ? 'Production data is unavailable.'
                  : productionRows.length
                    ? 'Eggs collected across all grades and quality categories.'
                    : 'No egg collections recorded today.'
              }
              href={`/reports/egg-production?date=${today}`}
              linkLabel="Daily egg production"
            />
          )}
          {canReadStock && (
            <Insight
              title="Egg stock"
              value={
                stockRows?.length && stockTotals
                  ? `${quantity.format(stockTotals.available)} eggs`
                  : undefined
              }
              detail={
                !stockRows
                  ? 'Stock data is unavailable.'
                  : stockRows.length && stockTotals
                    ? `Available stock · ${quantity.format(stockTotals.cold)} eggs in cold storage`
                    : 'No egg grades configured.'
              }
              href="/egg-stock"
              linkLabel="View egg stock"
            />
          )}
          {canReadFeed && (
            <Insight
              title="Latest feed batch"
              value={
                latestBatch?.data?.produced_kg &&
                `${latestBatch.data.produced_kg} kg`
              }
              detail={
                latestBatch?.error
                  ? 'Feed production data is unavailable.'
                  : latestBatch?.data
                    ? `${latestBatch.data.name} · ${latestBatch.data.produced_on}`
                    : 'No feed batches posted.'
              }
              href="/feed-production"
              linkLabel="View feed production"
            />
          )}
          {canReadSpending && (
            <Insight
              title={`${spendingLabel} this month`}
              value={
                spendingSummary?.success &&
                spendingSummary.data.entry_count !== '0'
                  ? `₹${spendingSummary.data.total_amount}`
                  : undefined
              }
              detail={
                !spendingSummary?.success
                  ? 'Spending data is unavailable.'
                  : spendingSummary.data.entry_count === '0'
                    ? 'No matching records this month.'
                    : `${quantity.format(BigInt(spendingSummary.data.entry_count))} records this month`
              }
              href={`/reports/spending?${spendingQuery({ from, to: today, category: '', page: 1 })}`}
              linkLabel="View spending report"
            />
          )}
        </div>
      ) : (
        <AdminPanel >
          No dashboard insights are available for your current access.
        </AdminPanel>
      )}
    </>
  );
}
