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
    <Button asChild variant="outline"><Link  href={`/flocks/${id}/mortality`}>
      Back to live counts
    </Link></Button>
  );
  if (
    access.status !== 'authenticated' ||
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

  const { data, error } = await access.supabase
    .from('flocks')
    .select('batch_code')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('Could not load the flock batch.');
  if (!data) notFound();
  return (
    <>
      <PageHeader
        title="Flock movements"
        description={`Batch ${data.batch_code}`}
        actions={back}
      />
      <FlockMovementsScreen
        flockId={id}
        canReadSetup={access.session.permissions.includes('farm.setup.read')}
        canMove={access.session.permissions.includes('flocks.movement.create')}
      />
    </>
  );
}
