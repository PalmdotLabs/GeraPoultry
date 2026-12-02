import type { AuthenticatedSession } from '@/lib/server/session-context';
import { redirect } from 'next/navigation';
import { getCookieSession } from '@/lib/server/session-context';

export type RolePageAccess =
  | {
      status: 'allowed';
      canManage: boolean;
      supabase: AuthenticatedSession['supabase'];
    }
  | { status: 'forbidden' };

export async function requireRoleReadAccess(
  destination: string,
): Promise<RolePageAccess> {
  const result = await getCookieSession();

  if (result.status === 'unauthenticated') {
    redirect(`/login?next=${encodeURIComponent(destination)}`);
  }

  if (
    result.status === 'forbidden' ||
    !result.session.permissions.includes('admin.access') ||
    !result.session.permissions.includes('roles.read')
  ) {
    return { status: 'forbidden' };
  }

  return {
    status: 'allowed',
    supabase: result.supabase,
    canManage: result.session.permissions.includes('roles.manage'),
  };
}
