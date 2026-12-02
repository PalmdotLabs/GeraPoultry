import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/admin/form-feedback';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AdminForbiddenState,
  AdminLoadingState,
} from '@/components/admin/admin-states';
import { EggCollectionListScreen } from '@/components/admin/egg-collection-list';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';

import { farmListPage } from '@/lib/server/farm-lists';

export const metadata: Metadata = { title: 'Egg collection' };

export default async function EggCollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const page = farmListPage((await searchParams).page);
  const access = await getAdminAccess(
    ['eggs.collection.read', 'eggs.collection.create'],
    '/egg-collections',
  );
  const permissions =
    access.status === 'allowed' ? access.session.permissions : [];
  const canReadSetup = permissions.includes('farm.setup.read');
  const canRecord = permissions.includes('eggs.collection.create');

  return (
    <>
      <PageHeader
        title="Egg collection"
        description="Review production by date, shed, shift, grade, and quality."
        actions={
          <>
            {canReadSetup && permissions.includes('eggs.collection.read') && (
              <Button asChild variant="outline"><Link
                
                href="/reports/egg-production"
              >
                Daily production report
              </Link></Button>
            )}
            {canRecord && canReadSetup && (
              <Button asChild><Link
                
                href="/egg-collections/new"
              >
                Record collection
              </Link></Button>
            )}
          </>
        }
      />
      {canRecord && !canReadSetup && (
        <FormFeedback tone="error"  role="alert">
          Recording collections requires access to shed and egg grade setup.
        </FormFeedback>
      )}
      {access.status === 'allowed' &&
      permissions.includes('eggs.collection.read') ? (
        <Suspense
          key={page}
          fallback={<AdminLoadingState title="Loading egg collections" />}
        >
          <EggCollectionListScreen
            supabase={access.supabase}
            canReadSetup={canReadSetup}
            page={page}
          />
        </Suspense>
      ) : access.status === 'forbidden' ? (
        <AdminForbiddenState />
      ) : (
        <EmptyRecords >
          Viewing collections requires collection read access.
        </EmptyRecords>
      )}
    </>
  );
}
