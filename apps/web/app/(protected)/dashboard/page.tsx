import { AdminPanel } from '@/components/admin/admin-panel';
import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { spendingReportSchema } from '@poultry/validation';
import { AdminLoadingState } from '@/components/admin/admin-states';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CalendarDays,
  Egg,
  Factory,
  ShoppingBasket,
  Sprout,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { reportLinks } from '@/lib/report-links';
import {
  readDailyEggSales,
  readDashboardVaccineReminders,
} from '@/lib/server/dashboard-operations';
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
  icon: Icon,
  tone,
}: {
  title: string;
  value?: ReactNode;
  detail: string;
  href: string;
  linkLabel: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <AdminPanel className="gap-3" data-tone={tone}>
      <span className="area-icon size-10">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-[1.85rem]/none font-semibold tracking-tight tabular-nums">
          {value || '—'}
        </p>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </div>
      <Link
        className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm font-semibold text-primary hover:underline"
        href={href}
      >
        {linkLabel}{' '}
        <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    </AdminPanel>
  );
}

const quickActions = [
  {
    label: 'Record egg collection',
    description: 'Log eggs by shed, shift and grade.',
    href: '/egg-collections/new',
    requires: ['eggs.collection.create', 'farm.setup.read'],
    icon: Egg,
    tone: 'gold',
  },
  {
    label: 'Register flock',
    description: 'Add a new arrival and assign birds to sheds.',
    href: '/flocks/new',
    requires: ['flocks.create', 'farm.setup.read'],
    icon: Sprout,
  },
  {
    label: 'Record feed batch',
    description: 'Select a formula and enter production weight.',
    href: '/feed-production?entry=new',
    requires: ['feed.production.create'],
    icon: Factory,
    tone: 'clay',
  },
  {
    label: 'Record expense',
    description: 'Log an operating cost and payment method.',
    href: '/expenses?entry=new',
    requires: ['expenses.create'],
    icon: Wallet,
    tone: 'blue',
  },
];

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

  const actions = quickActions.filter(({ requires }) =>
    requires.every((code) => permissions.includes(code)),
  );

  return (
    <>
      <header className="dashboard-hero rounded-2xl px-5 py-8 sm:px-8 sm:py-10">
        <p className="flex items-center gap-2 text-sm font-medium text-[#f2daaa]">
          <CalendarDays className="size-4" aria-hidden="true" /> {dateLabel}
        </p>
        <h1 className="mt-3 text-4xl sm:text-6xl">Farm dashboard</h1>
        <p className="mt-2 max-w-sm text-sm/relaxed text-[#e5e8dc]">
          Egg collection, stock, feed production and spending at a glance.
        </p>
        {canReadReports && (
          <Button
            asChild
            className="mt-5 bg-[#f0d9a3] text-[#302b20] hover:bg-[#f9e9bf]"
          >
            <Link href="/reports">
              <BarChart3 aria-hidden="true" /> View reports
            </Link>
          </Button>
        )}
      </header>
      <Suspense
        fallback={<AdminLoadingState title="Loading dashboard insights" />}
      >
        <DashboardInsights access={access} today={today} />
      </Suspense>
      {permissions.includes('flocks.read') && (
        <Suspense
          fallback={<AdminLoadingState title="Loading vaccination reminders" />}
        >
          <DashboardVaccinations access={access} today={today} />
        </Suspense>
      )}
      {actions.length > 0 && (
        <section aria-labelledby="quick-actions" className="grid gap-3">
          <h2
            id="quick-actions"
            className="text-lg font-semibold tracking-tight"
          >
            Quick actions
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {actions.map(({ label, description, href, icon: Icon, tone }) => (
              <Link
                key={href}
                href={href}
                data-tone={tone}
                className="group flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-input"
              >
                <span className="area-icon size-10">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="text-sm font-semibold group-hover:underline">
                    {label}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {description}
                  </span>
                </span>
                <ArrowRight
                  className="size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>
      )}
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
  const canReadSales = permissions.includes('eggs.sales.read');
  const canReadPurchases = permissions.includes('purchases.read');
  const canReadExpenses = permissions.includes('expenses.read');
  const canReadSpending = canReadPurchases || canReadExpenses;
  const from = `${today.slice(0, 7)}-01`;
  const [production, stock, latestBatch, spending, sales] = await Promise.all([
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
    canReadSales ? readDailyEggSales(supabase, today) : null,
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
      {canReadProduction ||
      canReadStock ||
      canReadFeed ||
      canReadSpending ||
      canReadSales ? (
        <section aria-labelledby="operations-overview" className="grid gap-3">
          <h2
            id="operations-overview"
            className="flex items-center gap-2 text-lg font-semibold tracking-tight"
          >
            <ArrowDownRight
              className="size-4 text-primary"
              aria-hidden="true"
            />{' '}
            Operations overview
          </h2>
          <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-stretch gap-3">
            {canReadProduction && (
              <Insight
                title="Egg production today"
                icon={Egg}
                tone="gold"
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
                icon={Boxes}
                tone="blue"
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
            {canReadSales && (
              <Insight
                title="Egg sales today"
                icon={ShoppingBasket}
                tone="gold"
                value={
                  sales &&
                  `₹${quantity.format(sales.paise / 100n)}.${String(sales.paise % 100n).padStart(2, '0')}`
                }
                detail={
                  !sales
                    ? 'Egg sales data is unavailable.'
                    : sales.count
                      ? `${quantity.format(sales.eggs)} eggs sold across ${quantity.format(sales.count)} ${sales.count === 1 ? 'sale' : 'sales'}.`
                      : 'No egg sales posted today.'
                }
                href="/egg-sales"
                linkLabel="View egg sales"
              />
            )}
            {canReadFeed && (
              <Insight
                title="Latest feed batch"
                icon={Factory}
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
                icon={Wallet}
                tone="clay"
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
                      : `${quantity.format(BigInt(spendingSummary.data.entry_count))} ${spendingSummary.data.entry_count === '1' ? 'record' : 'records'} this month`
                }
                href={`/reports/spending?${spendingQuery({ from, to: today, category: '', page: 1 })}`}
                linkLabel="View spending report"
              />
            )}
          </div>
        </section>
      ) : (
        <AdminPanel>
          No dashboard insights are available for your current access.
        </AdminPanel>
      )}
    </>
  );
}

async function DashboardVaccinations({
  access,
  today,
}: {
  access: AuthenticatedSession;
  today: string;
}) {
  const reminders = await readDashboardVaccineReminders(
    access.supabase,
    today,
  ).catch(() => null);
  return (
    <AdminPanel aria-labelledby="dashboard-vaccinations">
      <h2 id="dashboard-vaccinations" className="text-lg font-semibold">
        Vaccination reminders
      </h2>
      {reminders?.length ? (
        <ul className="grid divide-y text-sm">
          {reminders.map(
            ({
              id,
              flockId,
              batchCode,
              vaccine_name,
              dose_label,
              due_date,
            }) => (
              <li
                key={`${flockId}-${id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <Link
                  href={`/flocks/${flockId}/health`}
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {vaccine_name} · {dose_label} · {batchCode}
                </Link>
                <span
                  className={
                    due_date < today
                      ? 'font-medium text-destructive'
                      : 'text-muted-foreground'
                  }
                >
                  {due_date < today ? 'Overdue since' : 'Due'}{' '}
                  <time dateTime={due_date}>{due_date}</time>
                </span>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {reminders
            ? 'No vaccination reminders assigned to you.'
            : 'Vaccination reminders are unavailable.'}
        </p>
      )}
    </AdminPanel>
  );
}
