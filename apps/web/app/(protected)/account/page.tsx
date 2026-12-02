import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/page-header';
import { SessionAccount } from '@/components/session-account';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Account' };

export default async function AccountPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Faccount');
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.includes('admin.access')
  ) {
    return null;
  }

  return (
    <>
      <PageHeader
        title="Account"
        description="Your profile, assigned roles and current workspace permissions."
      />
      <SessionAccount session={access.session} />
    </>
  );
}
