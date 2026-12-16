import {
  SetupRequired,
  WorkspaceAction,
} from '@/components/admin/workspace-actions';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFeedback } from '@/components/admin/form-feedback';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { feedFormulaCompositionSchema } from '@poultry/validation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FeedFormulaForm } from '@/components/admin/feed-formula-form';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Feed formulas' };

export default async function FeedFormulasPage({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string; version?: string }>;
}) {
  const query = await searchParams;
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Ffeed-formulas');
  const permissions =
    access.status === 'authenticated' ? access.session.permissions : [];
  const canManage = permissions.includes('feed.formulas.manage');
  const canRead = permissions.includes('feed.formulas.read');
  const canStartBatch = permissions.includes('feed.production.create');
  const entry = canManage && (!canRead || query.entry === 'new');
  const header = (
    <PageHeader
      title={entry ? 'Add formula version' : 'Feed formulas'}
      actions={
        entry && canRead ? (
          <WorkspaceAction href="/feed-formulas">
            Back to feed formulas
          </WorkspaceAction>
        ) : !entry && canManage ? (
          <WorkspaceAction primary href="/feed-formulas?entry=new">
            Add formula version
          </WorkspaceAction>
        ) : undefined
      }
      description="Set recipe weights and review saved versions."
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
  if (!canManage && !canRead)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const previous =
    entry && canRead && query.version
      ? await supabase
          .from('feed_formula_history')
          .select('name,composition,basis_kg')
          .eq('id', query.version)
          .maybeSingle()
      : null;
  const [ingredients, history] = await Promise.all([
    entry
      ? supabase.from('feed_ingredients').select('id,name').order('name')
      : null,
    !entry
      ? supabase
          .from('feed_formula_history')
          .select('*')
          .order('name')
          .order('version', { ascending: false })
          .limit(50)
      : null,
  ]);
  const source = feedFormulaCompositionSchema.safeParse(
    previous?.data?.composition,
  );
  if (
    ingredients?.error ||
    history?.error ||
    (entry && canRead && query.version && (!previous?.data || !source.success))
  )
    return (
      <>
        {header}
        <FarmListRetry
          title="Could not load feed formulas"
          message="Try loading these records again."
        />
      </>
    );
  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {entry && (
          <AdminPanel className="max-w-3xl">
            <h2 className="text-lg font-semibold tracking-tight">
              Record a formula version
            </h2>
            {ingredients?.data?.length ? (
              <FeedFormulaForm
                existing={previous?.data?.name ?? undefined}
                originalBasis={previous?.data?.basis_kg ?? ''}
                originalWeights={Object.fromEntries(
                  source.data?.map((row) => [
                    row.ingredientId,
                    row.quantityKg,
                  ]) ?? [],
                )}
                ingredients={ingredients.data}
              />
            ) : (
              <SetupRequired
                canManage={session.roles.some(({ code }) => code === 'admin')}
                links={[
                  {
                    href: '/settings/ingredients',
                    label: 'Manage ingredients',
                  },
                ]}
              >
                Add an ingredient before recording a formula version.
              </SetupRequired>
            )}
          </AdminPanel>
        )}
        {history?.data && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Saved formula versions
            </h2>
            {history.data.length === 0 ? (
              <EmptyRecords>No feed formulas have been saved.</EmptyRecords>
            ) : (
              history.data.map((entry, index) => {
                const recipe = feedFormulaCompositionSchema.safeParse(
                  entry.composition,
                );
                return (
                  <article key={entry.id} className="grid gap-2 border-t pt-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold">
                          {entry.name} · Version {entry.version}{' '}
                          {history.data[index - 1]?.name !== entry.name
                            ? ' · Latest'
                            : ' · Earlier version'}
                        </h3>
                        <p className="text-sm">Basis {entry.basis_kg} kg</p>
                      </div>
                      {canManage &&
                        entry.id &&
                        history.data[index - 1]?.name !== entry.name && (
                          <WorkspaceAction
                            href={
                              '/feed-formulas?entry=new&version=' + entry.id
                            }
                          >
                            New version
                          </WorkspaceAction>
                        )}
                      {canStartBatch && entry.id && recipe.success && (
                        <WorkspaceAction
                          href={`/feed-production?entry=new&formulaVersionId=${entry.id}`}
                        >
                          Start batch
                        </WorkspaceAction>
                      )}
                    </div>
                    {recipe.success ? (
                      <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                        {recipe.data.map((ingredient) => (
                          <li key={ingredient.ingredientId}>
                            {ingredient.ingredientName} ·{' '}
                            {ingredient.quantityKg} kg
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <FormFeedback tone="error">
                        Recipe details could not be read.
                      </FormFeedback>
                    )}
                  </article>
                );
              })
            )}
          </AdminPanel>
        )}
      </div>
    </>
  );
}
