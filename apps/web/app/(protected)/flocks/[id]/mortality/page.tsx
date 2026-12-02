import { readFlockLiveCounts } from '@/lib/server/flock-details';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup } from '@/lib/server/farm-lists';
import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FlockMortalityScreen } from '@/components/admin/flock-mortality-screen';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = {
  title: 'Flock counts and mortality',
};

export default async function FlockMortalityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    notFound();
  }

  const access = await getCookieSession();
  const path = `/flocks/${id}/mortality`;
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(path)}`);

  const back = (
    <Button asChild variant="outline">
      <Link href="/flocks">Back to flocks</Link>
    </Button>
  );
  if (
    access.status === 'forbidden' ||
    !access.session.permissions.includes('admin.access') ||
    !access.session.permissions.includes('flocks.read')
  ) {
    return (
      <>
        <PageHeader
          title="Live bird counts"
          description="Review current bird counts by shed."
          actions={back}
        />
        <AdminForbiddenState permission="flocks.read" />
      </>
    );
  }

  const { supabase } = access;
  const canReadSetup = access.session.permissions.includes('farm.setup.read');
  const [{ data, error }, counts, sheds] = await Promise.all([
    access.supabase
      .from('flocks')
      .select('batch_code')
      .eq('id', id)
      .maybeSingle(),
    readAdminData(
      () => readFlockLiveCounts(supabase, id),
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
      <PageHeader
        title={`Batch ${data.batch_code}`}
        description="Review live bird counts and record losses by shed."
        actions={
          <>
            {access.session.permissions.includes('eggs.collection.read') && (
              <Button asChild>
                <Link href={`/flocks/${id}/hen-day`}>Hen-day production</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={`/flocks/${id}/movements`}>Shed movements</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/flocks/${id}/health`}>Flock health</Link>
            </Button>
            {back}
          </>
        }
      />
      <FlockMortalityScreen
        key={id}
        countsResult={counts}
        shedsResult={sheds}
        flockId={id}
        canRecord={access.session.permissions.includes(
          'flocks.mortality.create',
        )}
      />
    </>
  );
}
