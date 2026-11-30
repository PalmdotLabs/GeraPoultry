import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FlockArrivalForm } from '@/components/admin/flock-arrival-form';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Register flock | Fieldbook' };

export default async function RegisterFlockPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fflocks%2Fnew');
  const canRegister =
    access.status === 'authenticated' &&
    access.session.permissions.includes('flocks.create');
  const canReadSetup =
    canRegister && access.session.permissions.includes('farm.setup.read');
  const canManageSetup =
    canRegister && access.session.roles.some(({ code }) => code === 'admin');
  const suppliers =
    canReadSetup && access.session.permissions.includes('purchases.create')
      ? await access.supabase.from('suppliers').select('id,name').order('name')
      : undefined;

  return (
    <>
      <PageHeader
        title="Register flock"
        description="Record the batch arrival and allocate every housed bird to a shed."
        actions={
          <Link className="button button-secondary" href="/flocks">
            Back to flocks
          </Link>
        }
      />
      {canReadSetup ? (
        <FlockArrivalForm
          canManageSetup={canManageSetup}
          purchaseSuppliers={suppliers?.data}
        />
      ) : (
        <AdminForbiddenState
          permission={canRegister ? 'farm.setup.read' : 'flocks.create'}
        />
      )}
    </>
  );
}
