import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import { SetupRequired, WorkspaceAction } from './workspace-actions';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  LinkChickPurchaseForm,
  MedicinePurchaseCostCorrectionForm,
  MedicinePurchaseForm,
} from '@/components/admin/other-purchase-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export async function PurchaseWorkspace({
  kind,
  searchParams,
}: {
  kind: 'medicine' | 'chick';
  searchParams: Promise<{ entry?: string }>;
}) {
  const [access, query] = await Promise.all([getCookieSession(), searchParams]);
  const medicine = kind === 'medicine';
  const href = medicine ? '/medicine-purchases' : '/chick-purchases';
  const title = medicine ? 'Medicine and vaccine purchases' : 'Chick purchases';
  const action = medicine
    ? 'Record medicine or vaccine purchase'
    : 'Link purchase to flock arrival';
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(href)}`);
  const permissions =
    access.status === 'authenticated' ? access.session.permissions : [];
  const canRead = permissions.includes('purchases.read');
  const canCreate = permissions.includes('purchases.create');
  const canLink = !medicine && canCreate && permissions.includes('flocks.read');
  const canRegister =
    !medicine &&
    canCreate &&
    permissions.includes('flocks.create') &&
    permissions.includes('farm.setup.read');
  const canEnter = medicine ? canCreate : canLink;
  const entry = canEnter && (!canRead || query.entry === 'new');
  const header = (
    <PageHeader
      title={entry ? action : title}
      description={
        medicine
          ? 'Receive medicines and vaccines from suppliers.'
          : 'Review purchases linked to flock arrivals.'
      }
      actions={
        <>
          {entry && canRead && (
            <WorkspaceAction href={href}>Back to purchases</WorkspaceAction>
          )}
          {!entry && canEnter && (
            <WorkspaceAction primary href={`${href}?entry=new`}>
              {action}
            </WorkspaceAction>
          )}
          {canRegister && (
            <WorkspaceAction
              primary={!canEnter}
              href="/flocks/new?purchase=chicks"
            >
              Register flock with purchase details
            </WorkspaceAction>
          )}
        </>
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
  const { supabase, session } = access;
  const isAdmin = session.roles.some(({ code }) => code === 'admin');
  if (!canRead && !canCreate)
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const today = currentFarmDate();
  const [
    medicines,
    vaccines,
    suppliers,
    flocks,
    medicineHistory,
    chickHistory,
  ] = await Promise.all([
    entry && medicine
      ? supabase.from('medicines').select('id,name').order('name')
      : null,
    entry && medicine
      ? supabase.from('vaccines').select('id,name').order('name')
      : null,
    entry ? supabase.from('suppliers').select('id,name').order('name') : null,
    entry && canLink ? supabase.rpc('get_unpurchased_flock_arrivals') : null,
    canRead && !entry && medicine
      ? supabase
          .from('medicine_purchase_history')
          .select('*')
          .order('purchased_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    canRead && !entry && !medicine
      ? supabase.rpc('get_chick_purchase_history')
      : null,
  ]);
  if (
    [
      medicines,
      vaccines,
      suppliers,
      flocks,
      medicineHistory,
      chickHistory,
    ].some((result) => result?.error)
  )
    return (
      <>
        {header}
        <FarmListRetry
          title="Could not load purchase records"
          message="Try loading these records again."
        />
      </>
    );

  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {entry && medicine && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Purchase medicine or vaccines
            </h2>
            {!isAdmin &&
            (!suppliers?.data?.length ||
              (!medicines?.data?.length && !vaccines?.data?.length)) ? (
              <SetupRequired canManage={false} links={[]}>
                Add a supplier and a medicine or vaccine before recording a
                purchase.
              </SetupRequired>
            ) : (
              <MedicinePurchaseForm
                medicines={medicines?.data ?? []}
                vaccines={vaccines?.data ?? []}
                canManage={isAdmin}
                suppliers={suppliers?.data ?? []}
                today={today}
              />
            )}
          </AdminPanel>
        )}
        {medicineHistory?.data && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Recent medicine and vaccine purchases
            </h2>
            {!medicineHistory.data.length ? (
              <EmptyRecords>
                No medicine or vaccine purchases recorded.
              </EmptyRecords>
            ) : (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {medicineHistory.data.map((row) => (
                  <li key={row.id}>
                    <p>
                      {row.purchased_on} · {row.item_name} · {row.item_type} ·{' '}
                      {row.supplier_name}
                      {row.quantity !== null && ` · Quantity ${row.quantity}`} ·
                      ₹{row.purchase_cost}
                    </p>
                    {row.correction_version > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Originally ₹{row.original_purchase_cost}
                      </p>
                    )}
                    {isAdmin && (
                      <details className="mt-2 max-w-lg">
                        <summary className="cursor-pointer py-1 font-semibold text-primary">
                          Correct cost
                        </summary>
                        <MedicinePurchaseCostCorrectionForm
                          key={row.correction_version}
                          purchaseId={row.id}
                          version={row.correction_version}
                          currentCost={row.purchase_cost ?? ''}
                        />
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>
        )}
        {entry && canLink && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Chick purchase
            </h2>
            {!suppliers?.data?.length ? (
              <SetupRequired
                canManage={isAdmin}
                links={[
                  { href: '/settings/suppliers', label: 'Manage suppliers' },
                ]}
              >
                Add a supplier before linking a chick purchase.
              </SetupRequired>
            ) : (
              <LinkChickPurchaseForm
                flocks={
                  flocks?.data?.map((row) => ({
                    id: row.id,
                    name: `${row.batch_code} · ${row.birds_housed} birds`,
                  })) ?? []
                }
                suppliers={suppliers?.data ?? []}
                today={today}
              />
            )}
          </AdminPanel>
        )}
        {chickHistory?.data && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Recent chick purchases
            </h2>
            {!chickHistory.data.length ? (
              <EmptyRecords>No chick purchases recorded.</EmptyRecords>
            ) : (
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {chickHistory.data.map((row) => (
                  <li key={row.id}>
                    {row.purchased_on} · {row.batch_code} · {row.birds_housed}{' '}
                    birds · {row.supplier_name} · ₹{row.purchase_cost}
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>
        )}
        {!medicine && !canRead && !canLink && !canRegister && (
          <EmptyRecords>
            Chick purchases must be linked to a flock arrival. Ask your
            workspace administrator for flock access.
          </EmptyRecords>
        )}
      </div>
    </>
  );
}
