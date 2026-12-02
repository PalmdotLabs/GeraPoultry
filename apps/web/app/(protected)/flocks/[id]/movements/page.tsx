import { FlockRecordHeading } from '@/components/admin/flock-record-heading';
import {
  readFlockLiveCounts,
  readFlockMovements,
} from '@/lib/server/flock-details';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup } from '@/lib/server/farm-lists';
import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FlockMovementsScreen } from '@/components/admin/flock-movements-screen';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Flock movements' };

export default async function FlockMovementsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    notFound();
  const path = `/flocks/${id}/movements`;
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(path)}`);
  const back = (
    <Button asChild variant="outline">
      <Link href={`/flocks/${id}/mortality`}>Back to live counts</Link>
    </Button>
  );
  if (
    access.status !== 'authenticated' ||
    !access.session.permissions.includes('admin.access') ||
    !access.session.permissions.includes('flocks.read')
  ) {
    return (
      <>
        <PageHeader
          title="Flock movements"
          description="Review shed transfers."
          actions={back}
        />
        <AdminForbiddenState permission="flocks.read" />
      </>
    );
  }

  const { supabase } = access;
  const canReadSetup = access.session.permissions.includes('farm.setup.read');
  const canMove = access.session.permissions.includes('flocks.movement.create');
  const [{ data, error }, history, counts, sheds] = await Promise.all([
    access.supabase
      .from('flocks')
      .select('batch_code')
      .eq('id', id)
      .maybeSingle(),
    readAdminData(
      () => readFlockMovements(supabase, id),
      'Try loading the transfer history again.',
    ),
    readAdminData(
      () =>
        canMove && canReadSetup
          ? readFlockLiveCounts(supabase, id)
          : Promise.resolve(null),
      'Try loading the live bird counts again.',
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
        section="movements"
        canReadHenDay={access.session.permissions.includes(
          'eggs.collection.read',
        )}
      />
      <FlockMovementsScreen
        key={id}
        historyResult={history}
        countsResult={counts}
        shedsResult={sheds}
        flockId={id}
        canReadSetup={canReadSetup}
        canMove={canMove}
      />
    </>
  );
}
