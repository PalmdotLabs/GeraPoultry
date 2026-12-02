import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { SettingsDirectory } from '@/components/admin/settings-directory';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fsettings');
  if (access.status !== 'authenticated') return <AdminForbiddenState />;
  return <SettingsDirectory session={access.session} />;
}
