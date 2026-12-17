import { ReportDownload } from '@/components/admin/report-download';
import {
  SetupRequired,
  WorkspaceAction,
} from '@/components/admin/workspace-actions';
import { EmptyRecords } from '@/components/admin/empty-records';
import {
  FarmListPagination,
  FarmListRetry,
} from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { feedBatchIngredientSchema } from '@poultry/validation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FeedProductionForm } from '@/components/admin/feed-production-form';
import { PageHeader } from '@/components/admin/page-header';
import { FormFeedback } from '@/components/admin/form-feedback';
import { feedSourceRecordId } from '@/lib/feed-stock-report';
import { ReportRangeForm } from '@/components/admin/report-range-form';
import { farmListPage, listPageSize } from '@/lib/server/farm-lists';
import {
  currentFarmDate,
  reportRangeParams,
  resolveReportRange,
} from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Feed production' };
const path = '/feed-production';

export default async function FeedProductionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const access = await getCookieSession();
  const requestedVersion =
    typeof query.formulaVersionId === 'string' ? query.formulaVersionId : '';
  if (access.status === 'unauthenticated') {
    const next =
      query.entry === 'new'
        ? `${path}?${new URLSearchParams({ entry: 'new', formulaVersionId: requestedVersion })}`
        : path;
    redirect(`/login?${new URLSearchParams({ next })}`);
  }
  const permissions =
    access.status === 'authenticated' ? access.session.permissions : [];
  const canCreate = permissions.includes('feed.production.create');
  const canRead = permissions.includes('feed.production.read');
  const record = feedSourceRecordId(query.record);
  const entry = canCreate && (!canRead || query.entry === 'new');
  const hasDateFilter = query.from !== undefined || query.to !== undefined;
  const dates = hasDateFilter ? resolveReportRange(query) : null;
  const historyPath = dates?.valid
    ? `${path}?${reportRangeParams(dates.from, dates.to)}`
    : path;
  const page = record ? 1 : farmListPage(query.page);
  const offset = (page - 1) * listPageSize;
  const header = (
    <PageHeader
      title={entry ? 'Record feed batch' : 'Feed production'}
      actions={
        <>
          {canRead && !entry && (!dates || dates.valid) && (
            <ReportDownload
              path={path}
              filters={{ from: dates?.from, to: dates?.to, record }}
            />
          )}
          {entry && canRead ? (
            <WorkspaceAction href="/feed-production">
              Back to feed production
            </WorkspaceAction>
          ) : !entry && canCreate ? (
            <WorkspaceAction primary href="/feed-production?entry=new">
              Record feed batch
            </WorkspaceAction>
          ) : undefined}
        </>
      }
      description="Record feed batches and review ingredient costs."
    />
  );
  if (access.status === 'forbidden')
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const { supabase } = access;
  if (!canRead && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const batchQuery =
    canRead && !entry && (!dates || dates.valid)
      ? supabase
          .from('feed_batch_history')
          .select('*', { count: 'exact' })
          .order('produced_on', { ascending: false })
          .order('id')
          .range(offset, offset + listPageSize - 1)
      : null;
  if (batchQuery && dates?.from && dates.to) {
    batchQuery.gte('produced_on', dates.from).lte('produced_on', dates.to);
  }
  if (batchQuery && record) batchQuery.eq('id', record);

  const [versions, batches, stock] = await Promise.all([
    entry
      ? supabase
          .from('feed_formula_history')
          .select('id,name,version')
          .order('name')
          .order('version', { ascending: false })
      : null,
    batchQuery,
    canRead && !entry
      ? supabase
          .from('finished_feed_stock')
          .select('id,name,quantity_kg')
          .order('name')
      : null,
  ]);
  if (page > 1 && batches?.error?.code === 'PGRST103') {
    redirect(historyPath);
  }
  if (versions?.error || batches?.error || stock?.error)
    return (
      <>
        {header}
        <FarmListRetry
          title="Could not load feed production"
          message="Try loading these records again."
        />
      </>
    );

  const formulaVersions =
    versions?.data?.flatMap(({ id, name, version }) =>
      id && name && version !== null ? [{ id, name, version }] : [],
    ) ?? [];
  const initialVersion = formulaVersions.some(
    ({ id }) => id === requestedVersion,
  )
    ? requestedVersion
    : '';

  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {entry && (
          <AdminPanel className="max-w-3xl">
            <h2 className="text-lg font-semibold tracking-tight">
              Post a batch
            </h2>
            {formulaVersions.length ? (
              <>
                {requestedVersion && !initialVersion && (
                  <FormFeedback tone="info">
                    This formula version is unavailable. Choose a saved version.
                  </FormFeedback>
                )}
                <FeedProductionForm
                  key={initialVersion}
                  versions={formulaVersions}
                  date={currentFarmDate()}
                  initialVersion={initialVersion}
                  canPreviewStock={permissions.includes('purchases.read')}
                />
              </>
            ) : (
              <SetupRequired
                canManage={permissions.includes('feed.formulas.manage')}
                links={[
                  {
                    href: '/feed-formulas?entry=new',
                    label: 'Add formula version',
                  },
                ]}
              >
                Save a feed formula before recording production.
              </SetupRequired>
            )}
          </AdminPanel>
        )}
        {stock?.data && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Finished feed stock
            </h2>
            {stock.data.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {stock.data.map((row) => (
                  <li key={row.id} className="metric-tile" data-tone="gold">
                    <span className="text-sm font-medium">{row.name}</span>
                    <strong className="text-2xl tabular-nums">
                      {row.quantity_kg} <span className="text-sm">kg</span>
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRecords>No finished feed has been posted.</EmptyRecords>
            )}
          </AdminPanel>
        )}
        {canRead && !entry && (
          <AdminPanel id="feed-batches">
            <h2 className="text-lg font-semibold tracking-tight">
              {record ? 'Feed batch record' : 'Batch history'}
            </h2>
            {record ? (
              <WorkspaceAction href={path}>All feed batches</WorkspaceAction>
            ) : (
              <ReportRangeForm
                key={historyPath + JSON.stringify(dates)}
                path={path}
                from={dates?.from}
                to={dates?.to}
                resetLabel="All dates"
              />
            )}
            {dates && !dates.valid && (
              <FormFeedback tone="error">
                Choose valid start and end dates in order.
              </FormFeedback>
            )}
            {batches?.data?.length
              ? batches.data.map((row) => {
                  const ingredients = feedBatchIngredientSchema.safeParse(
                    row.ingredient_snapshot,
                  );
                  return (
                    <article
                      key={row.id}
                      className="grid gap-3 rounded-xl border p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold">
                          {row.name}{' '}
                          <span className="text-sm text-muted-foreground">
                            · Version {row.version}
                          </span>
                        </h3>
                        <time className="text-sm text-muted-foreground">
                          {row.produced_on}
                        </time>
                      </div>
                      <dl className="grid gap-2 sm:grid-cols-3">
                        <div className="metric-tile">
                          <dt className="text-xs">Produced</dt>
                          <dd className="font-semibold tabular-nums">
                            {row.produced_kg} kg
                          </dd>
                        </div>
                        <div className="metric-tile" data-tone="gold">
                          <dt className="text-xs">Ingredient cost</dt>
                          <dd className="font-semibold tabular-nums">
                            ₹{row.ingredient_cost}
                          </dd>
                        </div>
                        <div className="metric-tile">
                          <dt className="text-xs">Cost per kg</dt>
                          <dd className="font-semibold tabular-nums">
                            ₹{row.cost_per_kg}
                          </dd>
                        </div>
                      </dl>
                      {ingredients.success && (
                        <details>
                          <summary className="cursor-pointer py-1 text-sm font-semibold text-primary">
                            Ingredient cost breakdown
                          </summary>
                          <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                            {ingredients.data.map((line) => (
                              <li key={line.ingredientId}>
                                {line.ingredientName} · {line.quantityKg} kg at
                                ₹{line.unitCost}/kg · ₹{line.cost}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </article>
                  );
                })
              : batches && (
                  <EmptyRecords>
                    {batches.count ? (
                      <>
                        <p>No results on this page.</p>
                        <WorkspaceAction href={historyPath}>
                          Go to first page
                        </WorkspaceAction>
                      </>
                    ) : record ? (
                      'This feed batch could not be found.'
                    ) : dates ? (
                      'No feed batches match this date range.'
                    ) : (
                      'No feed batches have been posted.'
                    )}
                  </EmptyRecords>
                )}
            {!!batches?.data?.length && (
              <FarmListPagination
                path={historyPath}
                label="Feed batch history pages"
                page={page}
                perPage={listPageSize}
                total={batches.count ?? 0}
              />
            )}
          </AdminPanel>
        )}
      </div>
    </>
  );
}
