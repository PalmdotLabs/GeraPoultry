import { Suspense } from 'react';
import type { FlockList } from '@poultry/validation';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup, listFlocks } from '@/lib/server/farm-lists';
import { AdminLoadingState } from '@/components/admin/admin-states';
import { Button } from '@/components/ui/button';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { EggCollectionForm } from '@/components/admin/egg-collection-form';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';

export const metadata: Metadata = {
  title: 'Record egg collection',
};

async function loadFlockChoices(supabase: AuthenticatedSession['supabase']) {
  const flocks: FlockList['flocks'] = [];
  for (let page = 1; ; page++) {
    const result = await listFlocks(supabase, { page, perPage: 100 });
    flocks.push(...result.flocks);
    if (flocks.length >= result.total || result.flocks.length === 0)
      return flocks;
  }
}

async function CollectionForm({
  access,
}: {
  access: Pick<AuthenticatedSession, 'session' | 'supabase'>;
}) {
  const { session, supabase } = access;
  const setup = readAdminData(
    () =>
      Promise.all([
        listFarmSetup(supabase, 'sheds'),
        listFarmSetup(supabase, 'egg_grades'),
      ]),
    'Try loading sheds and grades again.',
  );
  const flockResult = readAdminData(
    () =>
      session.permissions.includes('flocks.read')
        ? loadFlockChoices(supabase)
        : Promise.resolve([]),
    'Try loading the flock list again.',
  );
  const setupResult = await setup;
  return (
    <EggCollectionForm
      operator={session.user}
      setupResult={setupResult}
      flockResult={flockResult}
      canManageSetup={session.roles.some(({ code }) => code === 'admin')}
    />
  );
}

export default async function RecordEggCollectionPage() {
  const access = await getAdminAccess(
    'eggs.collection.create',
    '/egg-collections/new',
  );
  const session = access.status === 'allowed' ? access.session : null;

  return (
    <>
      <PageHeader
        title="Record egg collection"
        description="Enter the tray and loose egg counts for a single shed, shift, and grade."
        actions={
          <Button asChild variant="outline">
            <Link href="/egg-collections">Back to collections</Link>
          </Button>
        }
      />
      {access.status === 'allowed' &&
      session?.permissions.includes('farm.setup.read') ? (
        <Suspense
          fallback={<AdminLoadingState title="Loading collection setup" />}
        >
          <CollectionForm access={access} />
        </Suspense>
      ) : (
        <AdminForbiddenState
          permission={session ? 'farm.setup.read' : 'eggs.collection.create'}
        />
      )}
    </>
  );
}
