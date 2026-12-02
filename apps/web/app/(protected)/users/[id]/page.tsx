import { readAdminData } from '@/lib/server/admin-read';
import { getAdministrativeUser } from '@/lib/server/admin-users';
import { listAdministrativeRoles } from '@/lib/server/admin-roles';
import { parseUuid } from '@/lib/server/admin-api';
import type { Metadata } from 'next';
import { UserDetailScreen } from '@/components/admin/user-detail-screen';
import { PageHeader } from '@/components/admin/page-header';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { getAdminAccess } from '@/components/admin/server-access';

export const metadata: Metadata = { title: 'User details' };

export default async function UserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await getAdminAccess('users.read', `/users/${id}`);

  if (access.status === 'forbidden') {
    return (
      <>
        <PageHeader
          title="User details"
          description="Inspect Auth and profile state, activation, and assigned roles."
        />
        <AdminForbiddenState permission="users.read" />
      </>
    );
  }

  const canManageUsers = access.session.permissions.includes('users.manage');
  const canReadRoles = access.session.permissions.includes('roles.read');
  const result = await readAdminData(async () => {
    const userId = parseUuid(id);
    const [user, catalog] = await Promise.all([
      getAdministrativeUser(access.supabase, userId),
      canManageUsers && canReadRoles
        ? listAdministrativeRoles(access.supabase)
        : null,
    ]);
    return { user, catalog };
  }, 'Try loading this user again.');

  return (
    <UserDetailScreen
      key={id}
      result={result}
      userId={id}
      canManageUsers={canManageUsers}
      canReadRoles={canReadRoles}
    />
  );
}
