import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  LinkChickPurchaseForm,
  MedicinePurchaseForm,
  MedicineSetupForm,
} from '@/components/admin/other-purchase-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = {
  title: 'Medicine and chick purchases',
};

export default async function OtherPurchasesPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fother-purchases');
  const header = (
    <PageHeader
      title="Medicine and chick purchases"
      description="Record medicine and vaccine receipts and link chick purchases to flock arrivals."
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
  const canRead = session.permissions.includes('purchases.read');
  const canCreate = session.permissions.includes('purchases.create');
  const canLink = canCreate && session.permissions.includes('flocks.read');
  const canRegister =
    canCreate &&
    session.permissions.includes('flocks.create') &&
    session.permissions.includes('farm.setup.read');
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
    canCreate
      ? supabase.from('medicines').select('id,name').order('name')
      : null,
    canCreate
      ? supabase.from('vaccines').select('id,name').order('name')
      : null,
    canCreate
      ? supabase.from('suppliers').select('id,name').order('name')
      : null,
    canLink ? supabase.rpc('get_unpurchased_flock_arrivals') : null,
    canRead
      ? supabase
          .from('medicine_purchase_history')
          .select('*')
          .order('purchased_on', { ascending: false })
          .order('id')
          .limit(50)
      : null,
    canRead ? supabase.rpc('get_chick_purchase_history') : null,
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
        {canCreate && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Purchase medicine or vaccines
            </h2>
            <MedicinePurchaseForm
              medicines={medicines?.data ?? []}
              vaccines={vaccines?.data ?? []}
              suppliers={suppliers?.data ?? []}
              today={today}
            />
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
                    {row.purchased_on} · {row.item_name} · {row.item_type} ·{' '}
                    {row.supplier_name}
                    {row.quantity !== null && ` · Quantity ${row.quantity}`} · ₹
                    {row.purchase_cost}
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>
        )}
        {(canLink || canRegister) && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Chick purchase
            </h2>
            {canLink && (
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
            {canRegister && (
              <Button asChild variant="outline">
                <Link href="/flocks/new">Register a new flock arrival</Link>
              </Button>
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
        {isAdmin && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Medicine setup
            </h2>
            <MedicineSetupForm />
          </AdminPanel>
        )}
      </div>
    </>
  );
}
