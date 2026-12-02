import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  IngredientPurchaseForm,
  IngredientPurchaseSetup,
} from '@/components/admin/ingredient-purchase-forms';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Ingredient purchases' };

export default async function IngredientPurchasesPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fingredient-purchases');
  const header = (
    <PageHeader
      title="Ingredient purchases"
      description="Receive feed ingredients and view stock by ingredient."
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
  const canRead = session.permissions.includes('purchases.read');
  const canCreate = session.permissions.includes('purchases.create');
  const canManage = session.roles.some(({ code }) => code === 'admin');
  if (!canRead && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const [ingredients, suppliers, stock, history] = await Promise.all([
    canCreate
      ? supabase.from('feed_ingredients').select('id,name').order('name')
      : null,
    canCreate
      ? supabase.from('suppliers').select('id,name').order('name')
      : null,
    canRead
      ? supabase.from('feed_ingredient_stock').select('*').order('name')
      : null,
    canRead
      ? supabase
          .from('ingredient_purchase_history')
          .select('*')
          .order('purchased_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
  ]);
  if (
    ingredients?.error ||
    suppliers?.error ||
    stock?.error ||
    history?.error
  ) {
    return (
      <>
        {header}
        <p role="alert">
          Could not load ingredient purchases. Reload to try again.
        </p>
      </>
    );
  }
  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {canCreate && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Receive an ingredient</h2>
            <IngredientPurchaseForm
              ingredients={ingredients?.data ?? []}
              suppliers={suppliers?.data ?? []}
            />
          </AdminPanel>
        )}
        {canRead && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Ingredient stock</h2>
            {!stock?.data?.length ? (
              <p>No ingredients have been configured.</p>
            ) : (
              <ul>
                {stock.data.map(
                  ({ id, name, quantity_kg, low_stock_kg, low_stock }) => (
                    <li key={id}>
                      <strong>{name}</strong> · {quantity_kg} kg
                      {low_stock && ' · Low stock'}
                      {low_stock_kg !== null &&
                        ` · Threshold ${low_stock_kg} kg`}
                    </li>
                  ),
                )}
              </ul>
            )}
          </AdminPanel>
        )}
        {canRead && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Recent purchases</h2>
            {!history?.data?.length ? (
              <p>No ingredient purchases recorded.</p>
            ) : (
              <ul>
                {history.data.map(
                  ({
                    id,
                    purchased_on,
                    ingredient,
                    supplier,
                    quantity_kg,
                    purchase_cost,
                  }) => (
                    <li key={id}>
                      {purchased_on} · {ingredient} · {supplier} · {quantity_kg}{' '}
                      kg · ₹{purchase_cost}
                    </li>
                  ),
                )}
              </ul>
            )}
          </AdminPanel>
        )}
        {canManage && <IngredientPurchaseSetup />}
      </div>
    </>
  );
}
