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

import { reportDateSchema } from '@poultry/validation';
import { farmListPage } from '@/lib/server/farm-lists';
import {
  reportRangeParams,
  resolveReportRange,
} from '@/lib/server/report-date';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata: Metadata = { title: 'Egg collection' };

export default async function EggCollectionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const page = farmListPage(query.page);
  const { date, shed, grade } = query;
  const hasSourceFilter =
    date !== undefined || shed !== undefined || grade !== undefined;
  const source =
    typeof date === 'string' &&
    reportDateSchema.safeParse(date).success &&
    typeof shed === 'string' &&
    uuid.test(shed) &&
    typeof grade === 'string' &&
    uuid.test(grade)
      ? { date, shed: shed.toLowerCase(), grade: grade.toLowerCase() }
      : undefined;
  const range = resolveReportRange(query, source?.date);
  const reportParams = range.valid
    ? reportRangeParams(range.from, range.to)
    : new URLSearchParams({ date: source?.date ?? '' });
  const reportPage = farmListPage(query.reportPage);
  if (reportPage > 1) reportParams.set('page', String(reportPage));
  const sourceParams = source && new URLSearchParams(source);
  if (sourceParams && range.valid && range.from && range.to) {
    sourceParams.set('from', range.from);
    sourceParams.set('to', range.to);
    if (reportPage > 1) sourceParams.set('reportPage', String(reportPage));
  }
  const listPath = sourceParams
    ? `/egg-collections?${sourceParams}`
    : '/egg-collections';
  const access = await getAdminAccess(
    ['eggs.collection.read', 'eggs.collection.create'],
    listPath,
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
              <Button asChild variant="outline">
                <Link
                  href={
                    source
                      ? `/reports/egg-production?${reportParams}`
                      : '/reports/egg-production'
                  }
                >
                  {source ? 'Back to egg production' : 'Egg production report'}
                </Link>
              </Button>
            )}
            {hasSourceFilter && (
              <Button asChild variant="outline">
                <Link href="/egg-collections">All collections</Link>
              </Button>
            )}
            {canRecord && canReadSetup && (
              <Button asChild>
                <Link href="/egg-collections/new">Record collection</Link>
              </Button>
            )}
          </>
        }
      />
      {canRecord && !canReadSetup && (
        <FormFeedback tone="error" role="alert">
          Recording collections requires access to shed and egg grade setup.
        </FormFeedback>
      )}
      {access.status === 'allowed' &&
      permissions.includes('eggs.collection.read') ? (
        hasSourceFilter && !source ? (
          <FormFeedback tone="error" role="alert">
            This collection filter is invalid. Open all collections or return to
            the production report.
          </FormFeedback>
        ) : (
          <Suspense
            key={page}
            fallback={<AdminLoadingState title="Loading egg collections" />}
          >
            <EggCollectionListScreen
              supabase={access.supabase}
              canReadSetup={canReadSetup}
              canReadFlocks={permissions.includes('flocks.read')}
              admin={access.session.roles.some((r) => r.code === 'admin')}
              page={page}
              source={source}
              listPath={listPath}
            />
          </Suspense>
        )
      ) : access.status === 'forbidden' ? (
        <AdminForbiddenState />
      ) : (
        <EmptyRecords>
          Viewing collections requires collection read access.
        </EmptyRecords>
      )}
    </>
  );
}
