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

export default async function FeedProductionPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Ffeed-production');
  const header = (
    <PageHeader
      title="Feed production"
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

  const { session, supabase } = access;
  const canRead = session.permissions.includes('feed.production.read');
  const canCreate = session.permissions.includes('feed.production.create');
  if (!canRead && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const [versions, batches, stock] = await Promise.all([
    canCreate
      ? supabase
          .from('feed_formula_history')
          .select('id,name,version')
          .order('name')
          .order('version', { ascending: false })
      : null,
    canRead
      ? supabase
          .from('feed_batch_history')
          .select('*')
          .order('produced_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    canRead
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
        <p role="alert">Could not load feed production. Reload to try again.</p>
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
        {canCreate && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Post a batch</h2>
            <FeedProductionForm
              versions={formulaVersions}
              date={currentFarmDate()}
            />
          </AdminPanel>
        )}
        {stock?.data && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Finished feed stock</h2>
            {stock.data.length ? (
              <ul>
                {stock.data.map((row) => (
                  <li key={row.id}>
                    {row.name} · {row.quantity_kg} kg
                  </li>
                ))}
              </ul>
            ) : (
              <p>No finished feed has been posted.</p>
            )}
          </AdminPanel>
        )}
        {batches?.data && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Recent batches</h2>
            {batches.data.length ? (
              batches.data.map((row) => {
                const ingredients = feedBatchIngredientSchema.safeParse(
                  row.ingredient_snapshot,
                );
                return (
                  <article key={row.id}>
                    <h3 className="text-sm font-semibold">
                      {row.name} · Version {row.version}
                    </h3>
                    <p>
                      {row.produced_on} · {row.produced_kg} kg · ₹
                      {row.ingredient_cost} total · ₹{row.cost_per_kg}/kg
                    </p>
                    {ingredients.success && (
                      <details>
                        <summary>Ingredient cost breakdown</summary>
                        <ul>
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
              <p>No feed batches have been posted.</p>
            )}
          </AdminPanel>
        )}
      </div>
    </>
  );
}
