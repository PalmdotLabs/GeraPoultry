import { readAdminData } from '@/lib/server/admin-read';
import { listAdministrativeRoles } from '@/lib/server/admin-roles';
import type { Metadata } from 'next';
import { requireRoleReadAccess } from '../role-access';
import { RoleEditorScreen } from '../role-editor-screen';
import { RoleForbiddenState, RolePageHeader } from '../role-ui';

export const metadata: Metadata = { title: 'Create role' };

export default async function NewRolePage() {
  const access = await requireRoleReadAccess('/roles/new');

  if (access.status === 'forbidden') {
    return (
      <>
        <RolePageHeader
          title="Create role"
          description="Define a custom role and explicitly choose its permissions."
        />
        <RoleForbiddenState />
      </>
    );
  }

  const result = await readAdminData(
    () => listAdministrativeRoles(access.supabase),
    'Try loading the role and permission catalog again.',
  );
  return (
    <RoleEditorScreen
      result={result}
      mode="create"
      canManage={access.canManage}
    />
  );
}
