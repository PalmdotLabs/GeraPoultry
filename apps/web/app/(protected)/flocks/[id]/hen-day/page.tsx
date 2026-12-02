import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { HenDayScreen } from '@/components/admin/hen-day-screen';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Hen-day production' };

export default async function HenDayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    notFound();

  const path = `/flocks/${id}/hen-day`;
  const session = await getCookieSession();
  if (session.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(path)}`);
  const back = (
    <Button asChild variant="outline"><Link  href={`/flocks/${id}/mortality`}>
      Back to live counts
    </Link></Button>
  );

  if (
    session.status !== 'authenticated' ||
    !['flocks.read', 'eggs.collection.read'].every((permission) =>
      session.session.permissions.includes(permission),
    )
  ) {
    return (
      <>
        <PageHeader
          title="Hen-day production"
          description="Review a flock’s production for one shed and date."
          actions={back}
        />
        <AdminForbiddenState />
      </>
    );
  }

  const { data, error } = await session.supabase
    .from('flocks')
    .select('batch_code')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('Could not load the flock batch.');
  if (!data) notFound();

  return (
    <>
      <PageHeader
        title="Hen-day production"
        description={`Batch ${data.batch_code}`}
        actions={back}
      />
      <HenDayScreen
        flockId={id}
        canReadSetup={session.session.permissions.includes('farm.setup.read')}
      />
    </>
  );
}
