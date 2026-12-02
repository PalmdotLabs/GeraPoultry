import { farmListPage } from '@/lib/server/farm-lists';
import { readAdminData } from '@/lib/server/admin-read';
import { listAdministrativeUsers } from '@/lib/server/admin-users';
import type { Metadata } from 'next';
import { UsersScreen } from '@/components/admin/users-screen';
import { PageHeader } from '@/components/admin/page-header';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { getAdminAccess } from '@/components/admin/server-access';

export const metadata: Metadata = { title: 'Users' };

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const access = await getAdminAccess('users.read', '/users');

  if (access.status === 'forbidden') {
    return (
      <>
        <PageHeader
          title="Users"
          description="Review Auth identity, profile access, invitations, and assigned roles."
        />
        <AdminForbiddenState permission="users.read" />
      </>
    );
  }

  const page = farmListPage((await searchParams).page);
  const result = await readAdminData(
    () => listAdministrativeUsers(access.supabase, page, 50),
    'Try loading this list again.',
  );
  return (
    <UsersScreen
      result={result}
      page={page}
      canManage={access.session.permissions.includes('users.manage')}
    />
  );
}
