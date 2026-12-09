import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { AdminLoadingState } from '@/components/admin/admin-states';
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  Egg,
  Factory,
  ShoppingBasket,
  Sprout,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import {
  readDailyEggSales,
  readDashboardHarvest,
  readDashboardLayers,
  readDashboardVaccineReminders,
} from '@/lib/server/dashboard-operations';
import { currentFarmDate } from '@/lib/server/report-date';
import {
  getCookieSession,
  type AuthenticatedSession,
} from '@/lib/server/session-context';
import { readShedBirds } from '@/lib/server/shed-operations';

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
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="area-icon size-9">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <div className="grid gap-2">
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
  const birds = permissions.includes('flocks.read')
    ? readShedBirds(access.supabase)
    : null;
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
      <header className="dashboard-hero rounded-2xl px-5 py-5 sm:px-8 sm:py-7">
        <p className="flex items-center gap-2 text-sm font-medium text-[#f2daaa]">
          <CalendarDays className="size-4" aria-hidden="true" /> {dateLabel}
        </p>
        <h1 className="mt-2 text-4xl sm:text-5xl">Farm operations</h1>
        <p className="mt-2 max-w-sm text-sm/relaxed text-[#e5e8dc]">
          Harvest, flock activity and daily mill operations.
        </p>
      </header>
      <Suspense
        fallback={<AdminLoadingState title="Loading dashboard insights" />}
      >
        <DashboardInsights access={access} today={today} birds={birds} />
      </Suspense>
      {birds && (
        <Suspense
          fallback={<AdminLoadingState title="Loading vaccination reminders" />}
        >
          <DashboardVaccinations access={access} today={today} birds={birds} />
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
  birds,
}: {
  access: AuthenticatedSession;
  today: string;
  birds: ReturnType<typeof readShedBirds> | null;
}) {
  const canReadProduction =
    permissions.includes('eggs.collection.read') &&
    permissions.includes('farm.setup.read');
  const canReadStock = permissions.includes('eggs.stock.read');
  const canReadFeed = permissions.includes('feed.production.read');
  const canReadSales = permissions.includes('eggs.sales.read');
  const canReadYield = birds && permissions.includes('eggs.collection.read');
  const [harvest, layers, stock, latestBatch, sales] = await Promise.all([
    canReadProduction
      ? readDashboardHarvest(supabase, today).catch(() => null)
      : null,
    birds
      ? readDashboardLayers(supabase, today, birds).catch(() => null)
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
    canReadSales ? readDailyEggSales(supabase, today) : null,
  ]);

  const todaysEggs = harvest?.at(-1)?.eggs ?? null;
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
  if (
    !canReadProduction &&
    !birds &&
    !canReadStock &&
    !canReadFeed &&
    !canReadSales
  ) {
    return (
      <AdminPanel>
        No dashboard insights are available for your current access.
      </AdminPanel>
    );
  }

  return (
    <>
      <section aria-labelledby="operations-overview" className="grid gap-3">
        <h2 id="operations-overview" className="sr-only">
          Operations overview
        </h2>
        <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] items-stretch gap-3">
          {birds && (
            <Insight
              title="Live layers"
              icon={UsersRound}
              value={
                layers && (layers.layers.length || !layers.unstaged)
                  ? quantity.format(layers.birds)
                  : undefined
              }
              detail={
                !layers
                  ? 'Live layer counts are unavailable.'
                  : [
                      layers.layers.length
                        ? `Birds across ${quantity.format(layers.layers.length)} layer ${layers.layers.length === 1 ? 'flock' : 'flocks'}.`
                        : 'No live flocks marked Layers.',
                      layers.unstaged
                        ? `${quantity.format(layers.unstaged)} without a stage.`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')
              }
              href="/flocks"
              linkLabel="View flocks"
            />
          )}
          {canReadProduction && (
            <Insight
              title="Today’s harvest"
              icon={Egg}
              tone="gold"
              value={
                todaysEggs === null ? undefined : quantity.format(todaysEggs)
              }
              detail={
                !harvest
                  ? 'Harvest data is unavailable.'
                  : todaysEggs === null
                    ? 'No egg collections recorded today.'
                    : 'Eggs collected across all grades and quality categories.'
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
                  ? quantity.format(stockTotals.available)
                  : undefined
              }
              detail={
                !stockRows
                  ? 'Stock data is unavailable.'
                  : stockRows.length && stockTotals
                    ? `Eggs available · ${quantity.format(stockTotals.cold)} in cold storage`
                    : 'No egg grades configured.'
              }
              href="/egg-stock"
              linkLabel="View egg stock"
            />
          )}
          {canReadSales && (
            <Insight
              title="Eggs sold today"
              icon={ShoppingBasket}
              tone="gold"
              value={sales ? quantity.format(sales.eggs) : undefined}
              detail={
                !sales
                  ? 'Egg sales data is unavailable.'
                  : sales.count
                    ? `Across ${quantity.format(sales.count)} posted ${sales.count === 1 ? 'sale' : 'sales'}.`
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
              tone="clay"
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
        </div>
      </section>
      {(canReadProduction || canReadYield) && (
        <div
          className={
            canReadProduction && canReadYield
              ? 'grid items-start gap-3 lg:grid-cols-[2fr_1fr]'
              : 'grid gap-3'
          }
        >
          {canReadProduction && <HarvestTrend harvest={harvest} />}
          {canReadYield && (
            <AdminPanel aria-labelledby="lay-yield">
              <h2 id="lay-yield" className="text-lg font-semibold">
                Lay yield
              </h2>
              <p className="text-sm text-muted-foreground">
                A lay yield trend needs dated laying-hen counts. For a single
                date, open a flock’s hen-day calculator and enter its count.
              </p>
              <Link
                href={
                  layers?.layers.length === 1
                    ? `/flocks/${layers.layers[0]}/hen-day`
                    : '/flocks'
                }
                className="text-sm font-semibold text-primary hover:underline"
              >
                {layers?.layers.length === 1
                  ? 'Open hen-day calculator'
                  : 'Choose a flock'}
                <ArrowUpRight
                  className="ml-1 inline size-4"
                  aria-hidden="true"
                />
              </Link>
            </AdminPanel>
          )}
        </div>
      )}
    </>
  );
}

const chartDate = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  timeZone: 'UTC',
});

function HarvestTrend({
  harvest,
}: {
  harvest: Awaited<ReturnType<typeof readDashboardHarvest>> | null;
}) {
  const maximum =
    harvest?.reduce(
      (max, { eggs }) => (eggs !== null && eggs > max ? eggs : max),
      1n,
    ) ?? 1n;

  return (
    <AdminPanel aria-labelledby="harvest-trend">
      <h2 id="harvest-trend" className="text-lg font-semibold">
        Harvest trend
      </h2>
      <p className="text-sm text-muted-foreground">
        Eggs collected over the last 7 days
      </p>
      {harvest?.some(({ eggs }) => eggs !== null) ? (
        <ul
          aria-label="Daily egg counts"
          className="grid grid-cols-7 gap-1 sm:gap-2"
        >
          {harvest.map(({ date, eggs }, index) => {
            const day =
              index === harvest.length - 1
                ? 'Today'
                : chartDate.format(new Date(date));
            return (
              <li key={date} className="grid min-w-0 gap-1 text-center">
                <div
                  aria-hidden="true"
                  className="flex h-28 items-end justify-center rounded-t-md border-b bg-muted/40 sm:h-36"
                >
                  {eggs !== null && (
                    <div
                      className="w-2/3 min-h-0.5 max-w-14 rounded-t bg-primary/60 data-[today=true]:bg-primary"
                      data-today={day === 'Today'}
                      style={{
                        height: `${Number((eggs * 10000n) / maximum) / 100}%`,
                      }}
                    />
                  )}
                </div>
                <time
                  dateTime={date}
                  className="text-xs font-medium text-muted-foreground"
                >
                  {day}
                </time>
                <span className="text-xs font-semibold break-all tabular-nums">
                  {eggs === null ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">No collection</span>
                    </>
                  ) : (
                    quantity.format(eggs)
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">
          {harvest
            ? 'No egg collections recorded in this period.'
            : 'Harvest history is unavailable.'}
        </p>
      )}
      {harvest && (
        <Link
          className="text-sm font-semibold text-primary hover:underline"
          href={`/reports/egg-production?from=${harvest[0].date}&to=${harvest[harvest.length - 1].date}`}
        >
          View harvest report
          <ArrowUpRight className="ml-1 inline size-4" aria-hidden="true" />
        </Link>
      )}
    </AdminPanel>
  );
}

async function DashboardVaccinations({
  access,
  today,
  birds,
}: {
  access: AuthenticatedSession;
  today: string;
  birds: ReturnType<typeof readShedBirds>;
}) {
  const reminders = await readDashboardVaccineReminders(
    access.supabase,
    today,
    birds,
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
