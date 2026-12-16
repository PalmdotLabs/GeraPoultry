import { redirect } from 'next/navigation';
import {
  getCookieSession,
  type AuthenticatedSession,
} from '@/lib/server/session-context';

export type AdminPermission =
  | 'purchases.read'
  | 'receivables.read'
  | 'trays.read'
  | 'admin.access'
  | 'users.read'
  | 'users.manage'
  | 'roles.read'
  | 'roles.manage'
  | 'audit.read'
  | 'farm.setup.read'
  | 'flocks.read'
  | 'flocks.create'
  | 'eggs.collection.read'
  | 'eggs.collection.create';

export type AdminAccess =
  | ({ status: 'allowed' } & Pick<AuthenticatedSession, 'session' | 'supabase'>)
  | { status: 'forbidden' };

export async function getAdminAccess(
  permission: AdminPermission | readonly AdminPermission[],
  destination: string,
): Promise<AdminAccess> {
  const result = await getCookieSession();

  if (result.status === 'unauthenticated') {
    redirect(`/login?next=${encodeURIComponent(destination)}`);
  }

  const allowedPermissions =
    typeof permission === 'string' ? [permission] : permission;
  if (
    result.status === 'forbidden' ||
    !result.session.permissions.includes('admin.access') ||
    !allowedPermissions.some((code) =>
      result.session.permissions.includes(code),
    )
  ) {
    return { status: 'forbidden' };
  }

  return {
    status: 'allowed',
    session: result.session,
    supabase: result.supabase,
  };
}
