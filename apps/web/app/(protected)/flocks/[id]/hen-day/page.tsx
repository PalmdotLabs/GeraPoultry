import { FlockRecordHeading } from '@/components/admin/flock-record-heading';
import { readFlockLiveCounts } from '@/lib/server/flock-details';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup } from '@/lib/server/farm-lists';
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
    <Button asChild variant="outline">
      <Link href={`/flocks/${id}/mortality`}>Back to live counts</Link>
    </Button>
  );

  if (
    session.status !== 'authenticated' ||
    !['admin.access', 'flocks.read', 'eggs.collection.read'].every(
      (permission) => session.session.permissions.includes(permission),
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

  const { supabase } = session;
  const canReadSetup = session.session.permissions.includes('farm.setup.read');
  const [{ data, error }, placements, sheds] = await Promise.all([
    session.supabase
      .from('flocks')
      .select('batch_code')
      .eq('id', id)
      .maybeSingle(),
    readAdminData(
      () => readFlockLiveCounts(supabase, id),
      'Try loading the shed placements again.',
    ),
    readAdminData(
      () =>
        canReadSetup ? listFarmSetup(supabase, 'sheds') : Promise.resolve([]),
      'Try loading the shed names again.',
    ),
  ]);
  if (error) throw new Error('Could not load the flock batch.');
  if (!data) notFound();

  return (
    <>
      <FlockRecordHeading
        flockId={id}
        batch={data.batch_code}
        section="hen-day"
        canReadHenDay={session.session.permissions.includes(
          'eggs.collection.read',
        )}
      />
      <HenDayScreen
        canReadLayReport={canReadSetup}
        key={id}
        placementsResult={placements}
        shedsResult={sheds}
        flockId={id}
      />
    </>
  );
}
