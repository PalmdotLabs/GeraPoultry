import { AdminPanel } from '@/components/admin/admin-panel';
import {
  AdminLoadingState,
  AdminForbiddenState,
} from '@/components/admin/admin-states';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { PageHeader } from '@/components/admin/page-header';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { Skeleton } from '@/components/ui/skeleton';
import {
  feedBarPercentage,
  feedProductionWindow,
  getFeedMillAccess,
} from '@/lib/feed-mill-overview';
import {
  readFeedMillFinishedStock,
  readFeedMillIngredients,
  readFeedMillProduction,
  readFeedMillRecentBatches,
  type FeedMillFinishedOverview,
  type FeedMillIngredientOverview,
  type FeedMillProductionOverview,
  type FeedMillRecentBatch,
} from '@/lib/server/feed-mill-operations';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';
import { formatFeed } from '@/lib/shed-metrics';
import {
  AlertTriangle,
  Boxes,
  Factory,
  Wheat,
  type LucideIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

export const metadata: Metadata = { title: 'Feed Mill' };

const quantity = new Intl.NumberFormat('en-IN');

type Result<Value> = Promise<Value | null>;
type QuantityRow = { id: string; name: string; units: bigint };

function SummaryHeading({
  title,
  icon: Icon,
}: {
  title: string;
  icon: LucideIcon;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      <span className="area-icon size-9">
        <Icon className="size-4" aria-hidden="true" />
      </span>
    </div>
  );
}

function SummaryCard({
  title,
  icon,
  tone,
  value,
  detail,
  href,
  linkLabel,
}: {
  title: string;
  icon: LucideIcon;
  tone?: string;
  value: ReactNode;
  detail: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <AdminPanel className="gap-3" data-tone={tone}>
      <SummaryHeading title={title} icon={icon} />
      <p className="text-[1.85rem]/none font-semibold tracking-tight wrap-anywhere tabular-nums">
        {value}
      </p>
      <p className="text-sm text-muted-foreground">{detail}</p>
      <Link
        className="mt-auto border-t pt-3 text-sm font-semibold text-primary hover:underline"
        href={href}
      >
        {linkLabel}
      </Link>
    </AdminPanel>
  );
}

function SummaryLoading({
  title,
  icon,
  tone,
}: {
  title: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <AdminPanel
      className="gap-3"
      data-tone={tone}
      aria-busy="true"
      role="status"
      aria-label={`Loading ${title.toLowerCase()}`}
    >
      <SummaryHeading title={title} icon={icon} />
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-2/3" />
    </AdminPanel>
  );
}

function SummaryError({
  title,
  icon,
  tone,
}: {
  title: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <AdminPanel className="gap-3" data-tone={tone}>
      <SummaryHeading title={title} icon={icon} />
      <FarmListRetry
        title={`Could not load ${title.toLowerCase()}`}
        message="This value is unavailable, not zero. Try the read again."
      />
    </AdminPanel>
  );
}

async function IngredientTotalCard({
  result,
}: {
  result: Result<FeedMillIngredientOverview>;
}) {
  const stock = await result;
  if (!stock) return <SummaryError title="Ingredient stock" icon={Wheat} />;
  return (
    <SummaryCard
      title="Ingredient stock"
      icon={Wheat}
      value={stock.rows.length ? formatFeed(stock.totalUnits) : '—'}
      detail={
        stock.rows.length
          ? `Across ${quantity.format(stock.rows.length)} configured ${stock.rows.length === 1 ? 'ingredient' : 'ingredients'}.`
          : 'No ingredients have been added.'
      }
      href="/ingredient-stock"
      linkLabel="View ingredient stock"
    />
  );
}

async function LowStockCard({
  result,
}: {
  result: Result<FeedMillIngredientOverview>;
}) {
  const stock = await result;
  if (!stock)
    return (
      <SummaryError title="Below threshold" icon={AlertTriangle} tone="gold" />
    );
  return (
    <SummaryCard
      title="Below threshold"
      icon={AlertTriangle}
      tone="gold"
      value={stock.rows.length ? quantity.format(stock.lowStockCount) : '—'}
      detail={
        !stock.rows.length
          ? 'No ingredient thresholds to evaluate.'
          : stock.lowStockCount
            ? 'Ingredients below their configured thresholds.'
            : 'No ingredients below their configured thresholds.'
      }
      href="/ingredient-stock"
      linkLabel="Review low stock"
    />
  );
}

function finishedFeedHref(permissions: readonly string[]) {
  if (permissions.includes('feed.production.read')) return '/feed-production';
  if (
    permissions.includes('feed.distribution.read') ||
    permissions.includes('feed.distribution.create')
  )
    return '/feed-distribution';
  return '/feed-sales';
}

async function FinishedStockCard({
  result,
  href,
}: {
  result: Result<FeedMillFinishedOverview>;
  href: string;
}) {
  const stock = await result;
  if (!stock)
    return (
      <SummaryError title="Finished feed available" icon={Boxes} tone="blue" />
    );
  return (
    <SummaryCard
      title="Finished feed available"
      icon={Boxes}
      tone="blue"
      value={stock.rows.length ? formatFeed(stock.totalUnits) : '—'}
      detail={
        stock.rows.length
          ? `Net mill stock across ${quantity.format(stock.rows.length)} ${stock.rows.length === 1 ? 'formula' : 'formulas'}.`
          : 'No finished feed has been produced.'
      }
      href={href}
      linkLabel="View finished feed"
    />
  );
}

async function ProductionCard({
  result,
}: {
  result: Result<FeedMillProductionOverview>;
}) {
  const production = await result;
  if (!production)
    return (
      <SummaryError title="Feed produced · 7 days" icon={Factory} tone="clay" />
    );
  return (
    <SummaryCard
      title="Feed produced · 7 days"
      icon={Factory}
      tone="clay"
      value={formatFeed(production.units)}
      detail={`${quantity.format(production.batchCount)} ${production.batchCount === 1 ? 'batch' : 'batches'} · ${production.window.from} to ${production.window.to}`}
      href="/feed-production"
      linkLabel="View feed production"
    />
  );
}

function QuantityBars({
  rows,
  label,
  tone = 'primary',
}: {
  rows: QuantityRow[];
  label: string;
  tone?: 'primary' | 'gold';
}) {
  const maximum = rows.reduce(
    (current, row) => (row.units > current ? row.units : current),
    0n,
  );
  return (
    <ul className="grid gap-4" aria-label={label}>
      {rows.map((row) => (
        <li key={row.id} className="grid min-w-0 gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            <span className="min-w-0 font-medium wrap-anywhere">
              {row.name}
            </span>
            <strong className="tabular-nums">{formatFeed(row.units)}</strong>
          </div>
          <div
            className="h-2.5 overflow-hidden rounded-full bg-secondary"
            aria-hidden="true"
          >
            <div
              className={`h-full rounded-full ${tone === 'gold' ? 'bg-[var(--heading-marker)]' : 'bg-primary'}`}
              style={{ width: `${feedBarPercentage(row.units, maximum)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

async function IngredientChart({
  result,
}: {
  result: Result<FeedMillIngredientOverview>;
}) {
  const stock = await result;
  if (!stock)
    return (
      <FarmListRetry
        title="Could not load ingredient balances"
        message="The chart is unavailable. Try this read again."
      />
    );
  if (!stock.rows.length)
    return <EmptyRecords>No ingredients have been added.</EmptyRecords>;
  return <QuantityBars rows={stock.rows} label="Current ingredient balances" />;
}

async function FinishedChart({
  result,
}: {
  result: Result<FeedMillFinishedOverview>;
}) {
  const stock = await result;
  if (!stock)
    return (
      <FarmListRetry
        title="Could not load finished feed"
        message="The chart is unavailable. Try this read again."
      />
    );
  if (!stock.rows.length)
    return <EmptyRecords>No finished feed has been produced.</EmptyRecords>;
  return (
    <QuantityBars
      rows={stock.rows}
      label="Finished feed available by formula"
      tone="gold"
    />
  );
}

async function RecentBatches({
  result,
}: {
  result: Result<FeedMillRecentBatch[]>;
}) {
  const batches = await result;
  if (!batches)
    return (
      <FarmListRetry
        title="Could not load recent batches"
        message="No batch history has been substituted. Try this read again."
      />
    );
  if (!batches.length)
    return <EmptyRecords>No feed batches have been posted.</EmptyRecords>;
  return (
    <ul className="grid divide-y">
      {batches.map((batch) => (
        <li
          key={batch.id}
          className="grid min-w-0 gap-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-6"
        >
          <div className="min-w-0">
            <h3 className="font-semibold wrap-anywhere">{batch.name}</h3>
            <p className="text-sm text-muted-foreground">
              Version {batch.version} ·{' '}
              <time dateTime={batch.produced_on}>{batch.produced_on}</time>
            </p>
          </div>
          <strong className="text-sm tabular-nums sm:text-right">
            {formatFeed(batch.units)}
          </strong>
        </li>
      ))}
    </ul>
  );
}

export default async function FeedMillPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Ffeed-mill');
  if (access.status === 'forbidden') return <AdminForbiddenState />;

  const { permissions } = access.session;
  const grants = getFeedMillAccess(permissions);
  const header = (
    <PageHeader
      title="Feed Mill operations"
      description="Current stock, seven-day production and recent batches."
      actions={
        grants.canCreateProduction && (
          <WorkspaceAction primary href="/feed-production?entry=new">
            Record feed batch
          </WorkspaceAction>
        )
      }
    />
  );
  if (!grants.canAccess)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const { supabase } = access;
  const ingredients = grants.canReadIngredients
    ? readFeedMillIngredients(supabase)
    : null;
  const finished = grants.canReadFinished
    ? readFeedMillFinishedStock(supabase)
    : null;
  const production = grants.canReadProduction
    ? readFeedMillProduction(supabase, feedProductionWindow(currentFarmDate()))
    : null;
  const recent = grants.canReadProduction
    ? readFeedMillRecentBatches(supabase)
    : null;
  const hasDataSection = Boolean(ingredients || finished || production);

  return (
    <>
      {header}
      {!hasDataSection && (
        <AdminPanel>
          <EmptyRecords>
            No overview data is available for your current access. Use the Feed
            Mill navigation to open your permitted workspace.
          </EmptyRecords>
        </AdminPanel>
      )}
      {hasDataSection && (
        <section aria-label="Feed Mill summary">
          <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-stretch gap-3">
            {ingredients && (
              <>
                <Suspense
                  fallback={
                    <SummaryLoading title="Ingredient stock" icon={Wheat} />
                  }
                >
                  <IngredientTotalCard result={ingredients} />
                </Suspense>
                <Suspense
                  fallback={
                    <SummaryLoading
                      title="Below threshold"
                      icon={AlertTriangle}
                      tone="gold"
                    />
                  }
                >
                  <LowStockCard result={ingredients} />
                </Suspense>
              </>
            )}
            {finished && (
              <Suspense
                fallback={
                  <SummaryLoading
                    title="Finished feed available"
                    icon={Boxes}
                    tone="blue"
                  />
                }
              >
                <FinishedStockCard
                  result={finished}
                  href={finishedFeedHref(permissions)}
                />
              </Suspense>
            )}
            {production && (
              <Suspense
                fallback={
                  <SummaryLoading
                    title="Feed produced · 7 days"
                    icon={Factory}
                    tone="clay"
                  />
                }
              >
                <ProductionCard result={production} />
              </Suspense>
            )}
          </div>
        </section>
      )}
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        {ingredients && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Ingredient balances
            </h2>
            <Suspense
              fallback={
                <AdminLoadingState title="Loading ingredient balances" />
              }
            >
              <IngredientChart result={ingredients} />
            </Suspense>
          </AdminPanel>
        )}
        {finished && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Finished feed by formula
            </h2>
            <Suspense
              fallback={
                <AdminLoadingState title="Loading finished feed by formula" />
              }
            >
              <FinishedChart result={finished} />
            </Suspense>
          </AdminPanel>
        )}
      </div>
      {recent && (
        <AdminPanel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">
              Recent batches
            </h2>
            <WorkspaceAction href="/feed-production">
              Full batch history
            </WorkspaceAction>
          </div>
          <Suspense
            fallback={<AdminLoadingState title="Loading recent batches" />}
          >
            <RecentBatches result={recent} />
          </Suspense>
        </AdminPanel>
      )}
    </>
  );
}
