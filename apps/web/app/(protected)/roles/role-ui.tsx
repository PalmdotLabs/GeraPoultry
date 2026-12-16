import {
  AdminForbiddenState,
  AdminLoadingState,
} from '@/components/admin/admin-states';

export { PageHeader as RolePageHeader } from '@/components/admin/page-header';
export { AdminErrorState as RoleErrorState } from '@/components/admin/admin-states';

export function RoleLoadingState({
  title = 'Loading roles',
  description,
  redirecting,
}: {
  title?: string;
  description?: string;
  redirecting?: boolean;
}) {
  return (
    <AdminLoadingState
      title={title}
      description={description}
      redirecting={redirecting}
    />
  );
}

export function RoleForbiddenState({
  management = false,
}: {
  management?: boolean;
}) {
  return (
    <AdminForbiddenState
      permission={management ? 'roles.manage' : 'roles.read'}
    />
  );
}
