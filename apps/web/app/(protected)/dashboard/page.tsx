import { getFeedMillAccess } from '@/lib/feed-mill-overview';
import {
  readFeedMillIngredients,
  readFeedMillFinishedStock,
} from '@/lib/server/feed-mill-operations';
import { formatFeed } from '@/lib/shed-metrics';
import { stockCounts, trays } from '@/lib/operations';
import { DashboardPayments } from '@/components/admin/payment-reminders';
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
        <p className="text-[1.55rem]/none wrap-anywhere font-semibold tracking-tight tabular-nums">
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
    label: 'Receive payment',
    description: 'Record an egg or feed receipt.',
    href: '/receivables?entry=new',
    requires: ['payments.create'],
    icon: ShoppingBasket,
  },
  {
    label: 'Record egg sale',
    description: 'Check sellable eggs and dispatch.',
    href: '/egg-sales?entry=new',
    requires: ['eggs.sales.create'],
    icon: Egg,
  },
  {
    label: 'Shed operations',
    description: 'Record losses, movements and vaccines.',
    href: '/sheds/operations',
    requires: ['farm.setup.read', 'flocks.read'],
    icon: UsersRound,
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

  return (
    <>
      <header className="dashboard-hero rounded-2xl px-5 py-4">
        <p className="flex items-center gap-2 text-sm font-medium text-[#f2daaa]">
          <CalendarDays className="size-4" aria-hidden="true" /> {dateLabel}
        </p>
        <h1 className="mt-2 text-2xl sm:text-3xl">Farm operations</h1>
        <p className="mt-2 max-w-sm text-sm/relaxed text-[#e5e8dc]">
          Review today’s priorities and record farm activity.
        </p>
      </header>
      <section aria-labelledby="priorities" className="grid gap-3">
        <h2 className="text-lg font-semibold" id="priorities">
          Today’s priorities
        </h2>
        <Suspense
          fallback={
            <AdminLoadingState title="Checking stock and collections" />
          }
        >
          <FarmPriorities access={access} today={today} />
        </Suspense>
        <div className="grid gap-3 xl:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
          {permissions.includes('receivables.read') && (
            <Suspense
              fallback={<AdminLoadingState title="Loading payment reminders" />}
            >
              <DashboardPayments access={access} today={today} />
            </Suspense>
          )}
          {birds && (
            <Suspense
              fallback={
                <AdminLoadingState title="Loading vaccination reminders" />
              }
            >
              <DashboardVaccinations
                access={access}
                today={today}
                birds={birds}
              />
            </Suspense>
          )}
        </div>
      </section>
      <Suspense
        fallback={<AdminLoadingState title="Loading dashboard insights" />}
      >
        <DashboardInsights access={access} today={today} birds={birds} />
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
  birds,
}: {
  access: AuthenticatedSession;
  today: string;
  birds: ReturnType<typeof readShedBirds> | null;
}) {
  const actions = quickActions.filter(({ requires }) =>
    requires.every((p) => permissions.includes(p)),
  );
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

  const recorded = harvest?.at(-1)?.attributed;
  const missing = recorded
    ? layers?.placements.filter(
        (b) => !recorded.has(b.flock_id + '/' + b.shed_id),
      )
    : null;
  const todaysEggs = harvest?.at(-1)?.eggs ?? null;
  const stockRows = stock?.data?.length === stock?.count ? stock?.data : null;
  const stockTotals = stockRows?.reduce(
    (totals, row) => {
      const counts = stockCounts(row);
      if (row.location === 'available') {
        totals.available += counts.sellable;
        totals.dirty += counts.dirty;
      }
      if (row.location === 'cold') totals.cold += counts.physical;
      return totals;
    },
    { available: 0n, cold: 0n, dirty: 0n },
  );
  if (
    !actions.length &&
    !canReadProduction &&
    !birds &&
    !canReadStock &&
    !canReadFeed &&
    !canReadSales
  ) {
    if (permissions.includes('receivables.read')) return null;
    return (
      <AdminPanel>
        No dashboard insights are available for your current access.
      </AdminPanel>
    );
  }

  return (
    <>
      {!!missing?.length && (
        <div className="rounded-xl border bg-card p-4 text-sm">
          <strong>Layer flocks without a collection attributed today</strong>
          <p className="text-muted-foreground">
            Check shed-only entries before adding a record. A confirmed zero
            counts as recorded.
          </p>
          <ul className="flex gap-3 flex-wrap mt-1">
            {missing.map((row) => (
              <li key={row.shed_id + row.flock_id}>
                <Link
                  href={'/sheds/' + row.shed_id}
                  className="font-semibold text-primary underline"
                >
                  {row.flocks?.batch_code} ·{' '}
                  {quantity.format(row.live_bird_count)} birds · Open shed
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <section aria-labelledby="operations-overview" className="grid gap-3">
        <h2 id="operations-overview" className="sr-only">
          Operations overview
        </h2>
        <div className="grid min-w-0 sm:grid-cols-2 xl:grid-cols-5 items-stretch gap-3">
          {birds && (
            <Insight
              title="Live birds"
              icon={UsersRound}
              value={layers ? quantity.format(layers.total) : undefined}
              detail={
                !layers
                  ? 'Live layer counts are unavailable.'
                  : [...layers.byStage]
                      .map(
                        ([label, count]) =>
                          label + ' · ' + quantity.format(count),
                      )
                      .join(' / ') || 'No live placements.'
              }
              href="/flocks"
              linkLabel="View flocks"
            />
          )}
          {canReadProduction && (
            <Insight
              title="Today’s egg collection"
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
              title="Sellable eggs"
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
                    ? `${trays(stockTotals.available)} · ${quantity.format(stockTotals.dirty)} dirty · ${quantity.format(stockTotals.available + stockTotals.dirty)} at farm · ${quantity.format(stockTotals.cold)} in cold storage`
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
      {actions.length > 0 && (
        <section aria-labelledby="quick-actions" className="grid gap-3">
          <h2
            id="quick-actions"
            className="text-lg font-semibold tracking-tight"
          >
            Quick actions
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {actions.map(({ label, description, href, icon: Icon, tone }) => (
              <Link
                key={href}
                href={href}
                data-tone={tone}
                className="group flex items-center gap-3 rounded-xl border bg-card px-3 py-2 hover:border-input"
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
                Lay percentage
              </h2>
              <p className="text-sm text-muted-foreground">
                Use dated laying-hen counts by flock and shed. Missing days are
                flagged.
              </p>
              <Link
                href={
                  permissions.includes('farm.setup.read')
                    ? '/reports/lay'
                    : '/flocks'
                }
                className="text-sm font-semibold text-primary hover:underline"
              >
                {permissions.includes('farm.setup.read')
                  ? 'Review dated counts'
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
        Egg collection trend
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
        Vaccination reminders {reminders?.length ? '· ' + reminders.length : ''}
      </h2>
      {reminders?.length ? (
        <ul className="grid max-h-60 divide-y overflow-auto text-sm">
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
                  href={`/flocks/${flockId}/health${access.session.permissions.includes('flocks.vaccination.create') ? '?dose=' + id + '#record-vaccination' : ''}`}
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

async function FarmPriorities({
  access,
  today,
}: {
  access: AuthenticatedSession;
  today: string;
}) {
  const {
    supabase,
    session: { permissions },
  } = access;
  const mill = getFeedMillAccess(permissions);
  const canCollect =
    permissions.includes('eggs.collection.read') &&
    permissions.includes('farm.setup.read');
  const [ingredients, feed, eggs] = await Promise.all([
    mill.canReadIngredients
      ? readFeedMillIngredients(supabase).catch(() => null)
      : null,
    mill.canReadFinished
      ? readFeedMillFinishedStock(supabase).catch(() => null)
      : null,
    canCollect
      ? supabase
          .from('egg_collections')
          .select('id', { head: true, count: 'exact' })
          .eq('collection_date', today)
      : null,
  ]);
  const notices = [
    canCollect && {
      title: 'Egg collection',
      value:
        eggs?.count == null
          ? 'Could not check'
          : eggs.count
            ? eggs.count +
              (eggs.count === 1 ? ' entry today' : ' entries today')
            : 'No entries today',
      href: '/egg-collections',
    },
    mill.canReadIngredients && {
      title: 'Low ingredients',
      value: ingredients
        ? ingredients.lowStockCount + ' below threshold'
        : 'Could not check',
      href: '/ingredient-stock',
    },
    mill.canReadFinished && {
      title: 'Finished feed at mill',
      value: feed ? formatFeed(feed.totalUnits) : 'Could not check',
      href: '/feed-mill',
    },
  ].filter((n) => n !== false);
  if (!notices.length)
    return (
      <p className="text-sm text-muted-foreground">
        Use the menu to open your assigned tasks.
      </p>
    );
  return (
    <div className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
      {notices.map(({ title, value, href }) => (
        <Link
          href={href}
          key={title}
          className="rounded-xl bg-card p-3 border text-sm hover:border-primary"
        >
          <span className="flex items-center justify-between text-muted-foreground">
            {title}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
          <strong>{value}</strong>
        </Link>
      ))}
    </div>
  );
}
