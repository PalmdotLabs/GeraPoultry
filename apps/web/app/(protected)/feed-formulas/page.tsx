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

export default async function FeedFormulasPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Ffeed-formulas');
  const header = (
    <PageHeader
      title="Feed formulas"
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
  const canManage = session.permissions.includes('feed.formulas.manage');
  if (!canManage && !session.permissions.includes('feed.formulas.read'))
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const [ingredients, history] = await Promise.all([
    canManage
      ? supabase.from('feed_ingredients').select('id,name').order('name')
      : null,
    supabase
      .from('feed_formula_history')
      .select('*')
      .order('name')
      .order('version', { ascending: false })
      .limit(50),
  ]);
  if (ingredients?.error || history.error)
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
        {canManage && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Record a formula version
            </h2>
            <FeedFormulaForm ingredients={ingredients?.data ?? []} />
          </AdminPanel>
        )}
        <AdminPanel>
          <h2 className="text-lg font-semibold tracking-tight">
            Saved formula versions
          </h2>
          {history.data.length === 0 ? (
            <EmptyRecords>No feed formulas have been saved.</EmptyRecords>
          ) : (
            history.data.map((entry) => {
              const recipe = feedFormulaCompositionSchema.safeParse(
                entry.composition,
              );
              return (
                <article key={entry.id}>
                  <h3 className="text-sm font-semibold">
                    {entry.name} · Version {entry.version}
                  </h3>
                  <p>Basis {entry.basis_kg} kg</p>
                  {recipe.success ? (
                    <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                      {recipe.data.map((ingredient) => (
                        <li key={ingredient.ingredientId}>
                          {ingredient.ingredientName} · {ingredient.quantityKg}{' '}
                          kg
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
      </div>
    </>
  );
}
