import { readAdminData } from '@/lib/server/admin-read';
import { listAdministrativeRoles } from '@/lib/server/admin-roles';
import type { Metadata } from 'next';
import { requireRoleReadAccess } from '../../role-access';
import { RoleEditorScreen } from '../../role-editor-screen';
import { RoleForbiddenState, RolePageHeader } from '../../role-ui';

export const metadata: Metadata = { title: 'Role details' };

export default async function EditRolePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const destination = `/roles/${encodeURIComponent(id)}/edit`;
  const access = await requireRoleReadAccess(destination);

  if (access.status === 'forbidden') {
    return (
      <>
        <RolePageHeader
          title="Role details"
          description="Review this role and its permission assignments."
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
      key={id}
      result={result}
      mode="edit"
      roleId={id}
      canManage={access.canManage}
    />
  );
}
