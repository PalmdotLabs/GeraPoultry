import { allRows } from '@/lib/server/report-pdf/types';
import { calculate } from '@/lib/operations';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { IngredientPurchaseForm } from '@/components/admin/ingredient-purchase-forms';
import {
  SetupRequired,
  WorkspaceAction,
} from '@/components/admin/workspace-actions';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Ingredient purchases' };

export default async function IngredientPurchasesPage({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string; ingredient?: string }>;
}) {
  const query = await searchParams;
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fingredient-purchases');
  const permissions =
    access.status === 'authenticated' ? access.session.permissions : [];
  const canRead = permissions.includes('purchases.read');
  const canCreate = permissions.includes('purchases.create');
  const entry = canCreate && (!canRead || query.entry === 'new');
  const header = (
    <PageHeader
      title={entry ? 'Receive ingredients' : 'Ingredient purchases'}
      description="Record feed ingredient deliveries and their purchase cost."
      actions={
        entry && canRead ? (
          <WorkspaceAction href="/ingredient-purchases">
            Back to purchases
          </WorkspaceAction>
        ) : !entry && canCreate ? (
          <WorkspaceAction primary href="/ingredient-purchases?entry=new">
            Receive ingredients
          </WorkspaceAction>
        ) : undefined
      }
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
  const canManage = session.roles.some(({ code }) => code === 'admin');
  if (!canRead && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const [ingredients, suppliers, history, brokers] = await Promise.all([
    entry
      ? supabase.from('feed_ingredients').select('id,name').order('name')
      : null,
    entry ? supabase.from('suppliers').select('id,name').order('name') : null,
    canRead && !entry
      ? supabase
          .from('ingredient_purchase_history')
          .select('*')
          .order('purchased_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    entry
      ? allRows((start, end) =>
          supabase
            .from('brokers')
            .select('id,name', { count: 'exact' })
            .order('name')
            .order('id')
            .range(start, end),
        ).then(
          (data) => ({ data, error: false }),
          () => ({ data: [], error: true }),
        )
      : null,
  ]);
  if (
    brokers?.error ||
    ingredients?.error ||
    suppliers?.error ||
    history?.error
  ) {
    return (
      <>
        {header}
        <FarmListRetry
          title="Could not load ingredient purchases"
          message="Try loading these records again."
        />
      </>
    );
  }
  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {entry && (
          <AdminPanel className="max-w-3xl">
            {!ingredients?.data?.length || !suppliers?.data?.length ? (
              <SetupRequired
                canManage={canManage}
                links={[
                  ...(!ingredients?.data?.length
                    ? [
                        {
                          href: '/settings/ingredients',
                          label: 'Manage ingredients',
                        },
                      ]
                    : []),
                  ...(!suppliers?.data?.length
                    ? [
                        {
                          href: '/settings/suppliers',
                          label: 'Manage suppliers',
                        },
                      ]
                    : []),
                ]}
              >
                Add an ingredient and a supplier before recording a delivery.
              </SetupRequired>
            ) : (
              <IngredientPurchaseForm
                brokers={brokers?.data ?? []}
                ingredients={ingredients.data}
                suppliers={suppliers.data}
                selectedIngredient={
                  ingredients.data.some(({ id }) => id === query.ingredient)
                    ? query.ingredient
                    : undefined
                }
              />
            )}
          </AdminPanel>
        )}
        {!entry && canRead && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Recent purchases
            </h2>
            {!history?.data?.length ? (
              <EmptyRecords>No ingredient purchases recorded.</EmptyRecords>
            ) : (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {history.data.map(
                  ({
                    id,
                    purchased_on,
                    ingredient,
                    supplier,
                    quantity_kg,
                    purchase_cost,
                    broker,
                    brokerage,
                    material_cost,
                  }) => (
                    <li key={id}>
                      {purchased_on} · {ingredient} · {supplier} · {quantity_kg}{' '}
                      kg ·{' '}
                      {broker && (
                        <>
                          Material ₹{material_cost} · {broker} brokerage ₹
                          {brokerage} · Stock cost{' '}
                        </>
                      )}
                      ₹{purchase_cost}{' '}
                      {purchase_cost &&
                        quantity_kg &&
                        ' · ₹' +
                          calculate(purchase_cost, quantity_kg, 'rate') +
                          '/kg'}
                    </li>
                  ),
                )}
              </ul>
            )}
          </AdminPanel>
        )}
      </div>
    </>
  );
}
