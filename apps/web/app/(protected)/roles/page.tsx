import { readAdminData } from '@/lib/server/admin-read';
import { listAdministrativeRoles } from '@/lib/server/admin-roles';
import type { Metadata } from 'next';
import { requireRoleReadAccess } from './role-access';
import { RolesScreen } from './roles-screen';
import { RoleForbiddenState, RolePageHeader } from './role-ui';

export const metadata: Metadata = { title: 'Roles' };

export default async function RolesPage() {
  const access = await requireRoleReadAccess('/roles');

  if (access.status === 'forbidden') {
    return (
      <>
        <RolePageHeader
          title="Roles"
          description="Review role definitions and their assigned permissions."
        />
        <RoleForbiddenState />
      </>
    );
  }

  const result = await readAdminData(
    () => listAdministrativeRoles(access.supabase),
    'Try loading the role and permission catalog again.',
  );
  return <RolesScreen result={result} canManage={access.canManage} />;
}
