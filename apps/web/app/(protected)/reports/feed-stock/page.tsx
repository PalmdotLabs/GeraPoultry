import { ReportDownload } from '@/components/admin/report-download';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { EmptyRecords } from '@/components/admin/empty-records';
import {
  FarmListPagination,
  FarmListRetry,
} from '@/components/admin/farm-list-controls';
import { FormFeedback } from '@/components/admin/form-feedback';
import { PageHeader } from '@/components/admin/page-header';
import { ReportRangeForm } from '@/components/admin/report-range-form';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { feedProductionWindow } from '@/lib/feed-mill-overview';
import {
  feedStockReportPath as path,
  getFeedReportAccess,
  type FeedActivitySection,
} from '@/lib/feed-stock-report';
import { farmListPage, listPageSize } from '@/lib/server/farm-lists';
import {
  readFeedMillFinishedStock,
  readFeedMillIngredients,
  type FeedMillFinishedOverview,
  type FeedMillIngredientOverview,
} from '@/lib/server/feed-mill-operations';
import { readFeedActivity } from '@/lib/server/feed-stock-report';
import {
  currentFarmDate,
  reportRangeParams,
  resolveReportRange,
} from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';
import { formatFeed } from '@/lib/shed-metrics';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Feed stock and costing' };

const sourceLinks: Record<
  FeedActivitySection,
  { path: string; anchor: string; label: string }
> = {
  production: {
    path: '/feed-production',
    anchor: 'feed-batches',
    label: 'View batch',
  },
  movements: {
    path: '/feed-distribution',
    anchor: 'feed-movements',
    label: 'View movement',
  },
  sales: { path: '/feed-sales', anchor: 'feed-sales', label: 'View sale' },
};

function StockPanel({
  title,
  stock,
  href,
  source,
}: {
  title: string;
  stock: FeedMillFinishedOverview | FeedMillIngredientOverview | null;
  href: string;
  source: string;
}) {
  return (
    <AdminPanel aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{title}</h3>
          {stock && (
            <p className="text-xl font-semibold tabular-nums">
              {formatFeed(stock.totalUnits)}
            </p>
          )}
        </div>
        <WorkspaceAction href={href}>{source}</WorkspaceAction>
      </div>
      {!stock ? (
        <FarmListRetry
          title={`Could not load ${title.toLowerCase()}`}
          message="Try loading the current balances again."
        />
      ) : stock.rows.length ? (
        <ul className="divide-y text-sm">
          {stock.rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2"
            >
              <span className="wrap-anywhere">
                {row.name}
                {'lowStock' in row && row.lowStock && (
                  <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
                    Low stock
                  </span>
                )}
              </span>
              <strong className="tabular-nums">{formatFeed(row.units)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyRecords>No balances are available.</EmptyRecords>
      )}
    </AdminPanel>
  );
}

export default async function FeedStockReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [query, access] = await Promise.all([searchParams, getCookieSession()]);
  const header = (
    <PageHeader
      title="Feed stock and costing"
      description="Review current mill stock and trace feed activity to its posted records."
      actions={<WorkspaceAction href="/reports">All reports</WorkspaceAction>}
    />
  );
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(path)}`);
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.includes('admin.access')
  ) {
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  }

  const {
    supabase,
    session: { permissions },
  } = access;
  const allowed = getFeedReportAccess(permissions);
  if (!allowed.ingredients && !allowed.finished)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const defaults = feedProductionWindow(currentFarmDate());
  const { from, to, valid } = resolveReportRange(
    query.from === undefined && query.to === undefined ? defaults : query,
  );
  const dates = valid && from && to ? { from, to } : null;
  const selected =
    allowed.sections.find(({ key }) => key === query.section) ??
    allowed.sections[0];
  const url = (section: FeedActivitySection) => {
    const params = reportRangeParams(from, to);
    params.set('section', section);
    return `${path}?${params}`;
  };

  const [ingredients, finished, activity] = await Promise.all([
    allowed.ingredients ? readFeedMillIngredients(supabase) : null,
    allowed.finished ? readFeedMillFinishedStock(supabase) : null,
    Promise.all(
      allowed.sections.map(async ({ key }) => ({
        key,
        data: dates ? await readFeedActivity(supabase, dates, key) : null,
      })),
    ),
  ]);
  const records = activity.find(({ key }) => key === selected?.key)?.data;
  const requestedPage = farmListPage(query.page);
  const page =
    records && (requestedPage - 1) * listPageSize < records.rows.length
      ? requestedPage
      : 1;
  const visible = records?.rows.slice(
    (page - 1) * listPageSize,
    page * listPageSize,
  );
  const source = selected && sourceLinks[selected.key];

  return (
    <>
      {header}
      <section className="grid gap-3" aria-labelledby="current-feed-stock">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="current-feed-stock" className="text-lg font-semibold">
              Current stock
            </h2>
            {dates && <ReportDownload path={path} filters={dates} />}
          </div>
          <p className="text-sm text-muted-foreground">
            Balances reflect all posted activity.
          </p>
        </div>
        <div
          className={cn(
            'grid min-w-0 items-start gap-4',
            allowed.ingredients && allowed.finished && 'lg:grid-cols-2',
          )}
        >
          {allowed.ingredients && (
            <StockPanel
              title="Ingredients"
              stock={ingredients}
              href="/ingredient-stock"
              source="Ingredient stock"
            />
          )}
          {allowed.finished && (
            <StockPanel
              title="Finished feed at the mill"
              stock={finished}
              href="/feed-mill"
              source="Feed mill"
            />
          )}
        </div>
      </section>
      {selected && source && (
        <AdminPanel aria-labelledby="feed-period-title">
          <h2 id="feed-period-title" className="text-lg font-semibold">
            Period activity
          </h2>
          <ReportRangeForm
            key={JSON.stringify([from, to])}
            path={path}
            from={from}
            to={to}
            resetLabel="Last 7 days"
          />
          {!dates ? (
            <FormFeedback tone="error">
              Choose valid start and end dates in order.
            </FormFeedback>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {activity.flatMap(({ key, data }) => {
                  const metrics =
                    key === 'movements'
                      ? [
                          { label: 'Transferred', units: data?.total },
                          { label: 'Returned', units: data?.returned },
                        ]
                      : [
                          {
                            label: key === 'production' ? 'Produced' : 'Sold',
                            units: data?.total,
                          },
                        ];
                  return metrics.map(({ label, units }) => (
                    <Link
                      key={label}
                      href={`${url(key)}#feed-activity-records`}
                      className="metric-tile hover:underline"
                    >
                      <span className="text-sm">{label}</span>
                      <strong className="tabular-nums">
                        {units === undefined
                          ? 'Unavailable'
                          : formatFeed(units)}
                      </strong>
                    </Link>
                  ));
                })}
              </div>
              <div
                id="feed-activity-records"
                className="grid scroll-mt-4 gap-4"
              >
                <nav
                  aria-label="Feed activity records"
                  className="flex flex-wrap gap-2 border-b"
                >
                  {allowed.sections.map(({ key, label }) => (
                    <Link
                      key={key}
                      href={`${url(key)}#feed-activity-records`}
                      aria-current={key === selected.key ? 'page' : undefined}
                      className={cn(
                        'border-b-2 px-2 py-2 text-sm font-medium',
                        key === selected.key
                          ? 'border-primary text-primary'
                          : 'border-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
                {!records ? (
                  <FarmListRetry
                    title="Could not load feed activity"
                    message="Try loading the selected period again."
                  />
                ) : visible?.length ? (
                  <>
                    <ul className="divide-y">
                      {visible.map((row) => (
                        <li
                          key={row.id}
                          className="grid gap-2 py-3 text-sm sm:grid-cols-[1fr_auto] sm:items-center"
                        >
                          <div className="min-w-0 wrap-anywhere">
                            <h3 className="font-semibold">{row.formula}</h3>
                            <p className="text-muted-foreground">
                              <time dateTime={row.date}>{row.date}</time> ·{' '}
                              {row.detail}
                            </p>
                            <p className="tabular-nums">
                              {row.direction && `${row.direction} · `}
                              {formatFeed(row.units)}
                              {row.cost && ` · ${row.cost}`}
                            </p>
                          </div>
                          <WorkspaceAction
                            href={`${source.path}?record=${encodeURIComponent(row.id)}#${source.anchor}`}
                          >
                            {source.label}
                          </WorkspaceAction>
                        </li>
                      ))}
                    </ul>
                    <FarmListPagination
                      path={url(selected.key)}
                      label="Feed activity pages"
                      page={page}
                      perPage={listPageSize}
                      total={records.rows.length}
                    />
                  </>
                ) : (
                  <EmptyRecords>No records match this date range.</EmptyRecords>
                )}
              </div>
            </>
          )}
        </AdminPanel>
      )}
    </>
  );
}
