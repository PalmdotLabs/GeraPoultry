import { getCookieSession } from '@/lib/server/session-context';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/page-header';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { WorkspaceAction } from '@/components/admin/workspace-actions';

export const metadata = { title: 'Purchases' };

export default async function OtherPurchasesPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fother-purchases');
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.some(
      (code) => code === 'purchases.read' || code === 'purchases.create',
    )
  )
    return <AdminForbiddenState />;
  return (
    <>
      <PageHeader
        title="Purchases"
        description="Choose the type of purchase you want to review or record."
      />
      <div className="flex flex-wrap gap-2">
        <WorkspaceAction href="/ingredient-purchases">
          Ingredients
        </WorkspaceAction>
        <WorkspaceAction href="/medicine-purchases">
          Medicines and vaccines
        </WorkspaceAction>
        <WorkspaceAction href="/chick-purchases">Chicks</WorkspaceAction>
        <WorkspaceAction href="/egg-purchases">Eggs</WorkspaceAction>
        <WorkspaceAction href="/paper-tray-purchases">
          Paper trays
        </WorkspaceAction>
      </div>
    </>
  );
}
