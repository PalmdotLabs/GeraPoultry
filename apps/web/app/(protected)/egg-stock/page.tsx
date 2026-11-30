import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  EggPurchaseForm,
  EggStockSettingsForm,
  EggStorageForm,
} from '@/components/admin/egg-stock-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Egg stock | Fieldbook' };

export default async function EggStockPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fegg-stock');
  const header = (
    <PageHeader
      title="Egg stock"
      description="Review farm collections and purchased eggs by grade."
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
  const canMove = session.permissions.includes('eggs.stock.move');
  const canReadStock = session.permissions.includes('eggs.stock.read');
  const canReadPurchases = session.permissions.includes('purchases.read');
  const canCreate = session.permissions.includes('purchases.create');
  const canReadGrades = session.permissions.includes('farm.setup.read');
  const canManage = session.roles.some(({ code }) => code === 'admin');
  if (!canReadStock && !canMove && !canReadPurchases && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const [grades, stock, settings, purchases, movements] = await Promise.all([
    canMove ||
    canReadStock ||
    (canReadGrades && (canCreate || canReadPurchases))
      ? supabase.from('egg_grades').select('id,name').order('name')
      : null,
    canReadStock ? supabase.rpc('get_egg_storage_stock') : null,
    canReadStock || canMove
      ? supabase.from('egg_stock_settings').select('include_dirty').single()
      : null,
    canReadPurchases
      ? supabase
          .from('egg_purchase_history')
          .select('*')
          .order('purchased_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    canReadStock
      ? supabase
          .from('egg_storage_movements')
          .select(
            'id,grade_id,moved_on,direction,egg_count,farm_count,dirty_count',
          )
          .order('moved_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
  ]);
  if (
    grades?.error ||
    stock?.error ||
    settings?.error ||
    purchases?.error ||
    movements?.error
  ) {
    return (
      <>
        {header}
        <p role="alert">
          Could not load egg stock records. Reload to try again.
        </p>
      </>
    );
  }
  const gradeNames = new Map(
    (grades?.data ?? []).map(({ id, name }) => [id, name]),
  );
  return (
    <>
      {header}
      <div className="admin-detail-stack">
        {stock?.data && settings?.data && (
          <section className="admin-panel admin-form-panel">
            <h2>Stock by grade</h2>
            <p>
              Dirty or stained eggs are{' '}
              {settings.data.include_dirty ? 'included in' : 'excluded from'}{' '}
              these totals.
            </p>
            {stock.data.length === 0 ? (
              <p>No egg grades have been configured.</p>
            ) : (
              (
                [
                  ['available', 'Available stock'],
                  ['cold', 'Cold storage'],
                ] as const
              ).map(([location, label]) => (
                <div key={location}>
                  <h3>{label}</h3>
                  <ul>
                    {stock.data
                      .filter((row) => row.location === location)
                      .map((row) => (
                        <li key={row.grade_id}>
                          <strong>
                            {row.grade_name} · {row.stock_count} eggs
                          </strong>{' '}
                          · Farm good {row.farm_good_count} · Farm dirty{' '}
                          {row.farm_dirty_count} · Purchased{' '}
                          {row.purchased_count}
                        </li>
                      ))}
                  </ul>
                </div>
              ))
            )}
            {canManage && (
              <EggStockSettingsForm
                includeDirty={settings.data.include_dirty}
              />
            )}
          </section>
        )}
        {canMove && settings?.data && (
          <section className="admin-panel admin-form-panel">
            <h2>Move eggs</h2>
            <EggStorageForm
              grades={grades?.data ?? []}
              includeDirty={settings.data.include_dirty}
              today={currentFarmDate()}
            />
          </section>
        )}
        {movements?.data && (
          <section className="admin-panel admin-form-panel">
            <h2>Recent stock movements</h2>
            {movements.data.length === 0 ? (
              <p>No stock movements recorded.</p>
            ) : (
              <ul>
                {movements.data.map((movement) => (
                  <li key={movement.id}>
                    {movement.moved_on} ·{' '}
                    {gradeNames.get(movement.grade_id) ?? movement.grade_id} ·{' '}
                    {movement.direction === 'store'
                      ? 'Moved to cold storage'
                      : 'Recovered to available stock'}{' '}
                    · {movement.egg_count} eggs · Farm {movement.farm_count} ·
                    Purchased {movement.egg_count - movement.farm_count}
                    {movement.dirty_count > 0 &&
                      ` · Dirty or stained ${movement.dirty_count}`}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {canCreate && (
          <section className="admin-panel admin-form-panel">
            <h2>Receive purchased eggs</h2>
            {canReadGrades ? (
              <EggPurchaseForm grades={grades?.data ?? []} />
            ) : (
              <p>
                Recording an egg purchase requires access to configured egg
                grades.
              </p>
            )}
          </section>
        )}
        {purchases?.data && (
          <section className="admin-panel admin-form-panel">
            <h2>Recent egg purchases</h2>
            {purchases.data.length === 0 ? (
              <p>No egg purchases recorded.</p>
            ) : (
              <ul>
                {purchases.data.map((row) => (
                  <li key={row.id}>
                    {row.purchased_on} · {row.source_name} ·{' '}
                    {gradeNames.get(row.grade_id ?? '') ?? row.grade_id} ·{' '}
                    {row.egg_count} eggs · ₹{row.purchase_cost}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}
