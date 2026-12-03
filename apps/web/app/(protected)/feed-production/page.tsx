import {
  SetupRequired,
  WorkspaceAction,
} from '@/components/admin/workspace-actions';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { feedBatchIngredientSchema } from '@poultry/validation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FeedProductionForm } from '@/components/admin/feed-production-form';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Feed production' };

export default async function FeedProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string }>;
}) {
  const query = await searchParams;
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Ffeed-production');
  const permissions =
    access.status === 'authenticated' ? access.session.permissions : [];
  const canCreate = permissions.includes('feed.production.create');
  const canRead = permissions.includes('feed.production.read');
  const entry = canCreate && (!canRead || query.entry === 'new');
  const header = (
    <PageHeader
      title={entry ? 'Record feed batch' : 'Feed production'}
      actions={
        entry && canRead ? (
          <WorkspaceAction href="/feed-production">
            Back to feed production
          </WorkspaceAction>
        ) : !entry && canCreate ? (
          <WorkspaceAction primary href="/feed-production?entry=new">
            Record feed batch
          </WorkspaceAction>
        ) : undefined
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

  const [versions, batches, stock] = await Promise.all([
    entry
      ? supabase
          .from('feed_formula_history')
          .select('id,name,version')
          .order('name')
          .order('version', { ascending: false })
      : null,
    canRead && !entry
      ? supabase
          .from('feed_batch_history')
          .select('*')
          .order('produced_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    canRead && !entry
      ? supabase
          .from('finished_feed_stock')
          .select('id,name,quantity_kg')
          .order('name')
      : null,
  ]);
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
              <FeedProductionForm
                versions={formulaVersions}
                date={currentFarmDate()}
              />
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
        {batches?.data && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Recent batches
            </h2>
            {batches.data.length ? (
              batches.data.map((row) => {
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
                              {line.ingredientName} · {line.quantityKg} kg at ₹
                              {line.unitCost}/kg · ₹{line.cost}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </article>
                );
              })
            ) : (
              <EmptyRecords>No feed batches have been posted.</EmptyRecords>
            )}
          </AdminPanel>
        )}
      </div>
    </>
  );
}
