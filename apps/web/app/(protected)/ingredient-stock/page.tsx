import { ReportDownload } from '@/components/admin/report-download';
import { AlertTriangle, Wheat } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { redirect } from 'next/navigation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { AdminTable } from '@/components/admin/admin-table';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { PageHeader } from '@/components/admin/page-header';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata = { title: 'Ingredient stock' };

export default async function IngredientStockPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fingredient-stock');
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.includes('purchases.read')
  )
    return <AdminForbiddenState />;
  const canCreate = access.session.permissions.includes('purchases.create');
  const canManage = access.session.roles.some(({ code }) => code === 'admin');
  const { data, error } = await access.supabase
    .from('feed_ingredient_stock')
    .select('*')
    .order('name');
  return (
    <>
      <PageHeader
        title="Ingredient stock"
        description="Review feed ingredient balances and low-stock thresholds."
        actions={
          <>
            {!error && <ReportDownload path="/ingredient-stock" />}
            <WorkspaceAction href="/ingredient-purchases">
              Purchase history
            </WorkspaceAction>
            {canCreate && (
              <WorkspaceAction primary href="/ingredient-purchases?entry=new">
                Receive ingredients
              </WorkspaceAction>
            )}
          </>
        }
      />
      {error ? (
        <FarmListRetry
          title="Could not load ingredient stock"
          message="Try again."
        />
      ) : (
        <AdminPanel>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="flex items-center gap-3 text-lg font-semibold">
              <span className="area-icon size-9">
                <Wheat className="size-5" aria-hidden="true" />
              </span>
              Ingredient balances
            </h2>
            {data.length > 0 && (
              <span
                data-tone="gold"
                className="flex items-center gap-2 rounded-full bg-[var(--tone-wash)] px-3 py-1.5 text-sm font-medium text-[var(--tone-ink)]"
              >
                <AlertTriangle className="size-4" aria-hidden="true" />
                {data.filter(({ low_stock }) => low_stock).length} below
                threshold
              </span>
            )}
          </div>
          {data.length ? (
            <AdminTable aria-label="Ingredient stock">
              <thead>
                <tr>
                  <th scope="col">Ingredient</th>
                  <th scope="col">Available (kg)</th>
                  <th scope="col">Low-stock threshold (kg)</th>
                  <th scope="col">Status</th>
                  {canCreate && <th scope="col">Action</th>}
                </tr>
              </thead>
              <tbody>
                {[...data]
                  .sort(
                    (left, right) =>
                      Number(Boolean(right.low_stock)) -
                      Number(Boolean(left.low_stock)),
                  )
                  .map(({ id, name, quantity_kg, low_stock_kg, low_stock }) => (
                    <tr key={id}>
                      <td>{name}</td>
                      <td className="font-semibold tabular-nums">
                        {quantity_kg}
                      </td>
                      <td>{low_stock_kg ?? 'Off'}</td>
                      <td>
                        {low_stock ? (
                          <Badge
                            data-tone="gold"
                            className="bg-[var(--tone-wash)] text-[var(--tone-ink)]"
                          >
                            Low stock
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                      {canCreate && (
                        <td>
                          <WorkspaceAction
                            href={`/ingredient-purchases?entry=new&ingredient=${id}`}
                          >
                            Receive {name}
                          </WorkspaceAction>
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </AdminTable>
          ) : (
            <EmptyRecords>
              <p>No ingredients have been added.</p>
              {canManage && (
                <WorkspaceAction href="/settings/ingredients">
                  Manage ingredients
                </WorkspaceAction>
              )}
            </EmptyRecords>
          )}
        </AdminPanel>
      )}
    </>
  );
}
