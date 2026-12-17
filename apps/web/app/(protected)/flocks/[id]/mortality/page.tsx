import { FlockRecordHeading } from '@/components/admin/flock-record-heading';
import { ArrowUpRight } from 'lucide-react';
import { WorkspaceOverlay } from '@/components/admin/workspace-overlay';
import { flockAge } from '@/lib/shed-metrics';
import { currentFarmDate } from '@/lib/server/report-date';
import { StageForm } from '@/components/admin/flock-health-form';
import {
  readFlockLiveCounts,
  readFlockStages,
} from '@/lib/server/flock-details';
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
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import {
  FarmListPagination,
  FarmListRetry,
} from '@/components/admin/farm-list-controls';
import { MortalityCorrectionForm } from '@/components/admin/mortality-correction-form';
import { farmListPage, listPageSize } from '@/lib/server/farm-lists';

export const metadata: Metadata = {
  title: 'Flock counts and mortality',
};

export default async function FlockMortalityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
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
  const canCorrect =
    canReadSetup && access.session.roles.some(({ code }) => code === 'admin');
  const page = farmListPage((await searchParams).page);
  const offset = (page - 1) * listPageSize;
  const [{ data, error }, counts, sheds, breeds, entries, stages] =
    await Promise.all([
      access.supabase
        .from('flocks')
        .select('batch_code,breed_id,arrival_date,age_at_arrival,age_unit')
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
      canReadSetup
        ? readAdminData(
            () => listFarmSetup(supabase, 'breeds'),
            'Try loading the flock breed again.',
          )
        : null,
      canCorrect
        ? supabase
            .from('flock_mortality')
            .select(
              'id,shed_id,recorded_date,bird_count,corrected_bird_count,correction_version',
              { count: 'exact' },
            )
            .eq('flock_id', id)
            .order('recorded_date', { ascending: false })
            .order('id')
            .range(offset, offset + listPageSize - 1)
        : null,
      readAdminData(
        () => readFlockStages(supabase, id, 1),
        'Try loading the flock stage again.',
      ),
    ]);
  if (page > 1 && entries?.error?.code === 'PGRST103') redirect(path);
  if (error) throw new Error('Could not load the flock batch.');
  if (!data) notFound();
  const shedNames = new Map(sheds.data?.map(({ id, name }) => [id, name]));

  const today = currentFarmDate();
  const breedName = breeds?.data?.find(({ id }) => id === data.breed_id)?.name;
  const arrivalDate = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(data.arrival_date));
  const arrived = data.arrival_date <= today;
  const description = [
    breedName,
    `${arrived ? 'Arrived' : 'Arrives'} ${arrivalDate}`,
    arrived ? `Age ${flockAge(data, today)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const currentStage = stages.data?.[0]?.stage;
  const canSetStage = access.session.permissions.includes(
    'flocks.stage.create',
  );

  return (
    <>
      <FlockRecordHeading
        flockId={id}
        batch={data.batch_code}
        section="mortality"
        canReadMortality={canCorrect}
        description={description}
        canReadHenDay={access.session.permissions.includes(
          'eggs.collection.read',
        )}
      />
      <FlockMortalityScreen
        key={id}
        countsResult={counts}
        shedsResult={sheds}
        flockId={id}
        canRecord={access.session.permissions.includes(
          'flocks.mortality.create',
        )}
        stageSummary={
          <div
            id="flock-current-stage"
            className="grid min-w-0 scroll-mt-4 content-start gap-2 p-4 sm:px-5"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-sm font-medium text-muted-foreground">
                Current stage
              </h2>
              <Link
                href={`/flocks/${id}/health#flock-stage-history`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Stage history{' '}
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </Link>
            </div>
            {stages.error ? (
              <FarmListRetry
                title="Could not load flock stage"
                message={stages.error}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-xl font-semibold wrap-anywhere">
                  {currentStage ?? 'Stage unset'}
                </p>
                {canSetStage && (
                  <WorkspaceOverlay
                    title="Update flock stage"
                    trigger={currentStage ? 'Change stage' : 'Set stage'}
                  >
                    <div className="grid gap-1 text-sm text-muted-foreground">
                      <p>
                        Batch {data.batch_code} ·{' '}
                        {currentStage ?? 'Stage unset'}
                      </p>
                      <p>Applies to this flock across all sheds.</p>
                    </div>
                    <StageForm flockId={id} />
                  </WorkspaceOverlay>
                )}
              </div>
            )}
          </div>
        }
        mortalityHistory={
          entries && (
            <AdminPanel aria-labelledby="mortality-correction-history">
              <h2
                id="mortality-correction-history"
                className="text-lg font-semibold tracking-tight"
              >
                Mortality history
              </h2>
              {entries.error ? (
                <FarmListRetry
                  title="Could not load mortality entries"
                  message="Try loading these records again."
                />
              ) : entries.data.length ? (
                <>
                  <ul className="divide-y border-y">
                    {entries.data.map((entry) => {
                      const effectiveCount =
                        entry.corrected_bird_count ?? entry.bird_count;
                      return (
                        <li key={entry.id} className="grid gap-1 py-3">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <p className="text-sm font-semibold">
                              {shedNames.get(entry.shed_id) ??
                                entry.shed_id.slice(0, 8)}
                            </p>
                            <p className="text-sm font-medium tabular-nums">
                              {effectiveCount.toLocaleString('en-IN')}{' '}
                              {effectiveCount === 1
                                ? 'bird lost'
                                : 'birds lost'}
                            </p>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            <time dateTime={entry.recorded_date}>
                              {entry.recorded_date}
                            </time>
                            {' · Entry '}
                            {entry.id.slice(0, 8)}
                            {entry.correction_version > 0 &&
                              ` · Originally recorded as ${entry.bird_count.toLocaleString('en-IN')}`}
                          </p>
                          <details className="max-w-lg">
                            <summary className="cursor-pointer py-1 text-sm font-semibold text-primary">
                              Correct count
                            </summary>
                            <MortalityCorrectionForm
                              key={entry.correction_version}
                              flockId={id}
                              mortalityId={entry.id}
                              version={entry.correction_version}
                              currentCount={effectiveCount}
                            />
                          </details>
                        </li>
                      );
                    })}
                  </ul>
                  {((entries.count ?? 0) > listPageSize || page > 1) && (
                    <FarmListPagination
                      path={path}
                      page={page}
                      perPage={listPageSize}
                      total={entries.count ?? 0}
                      label="Mortality entry pages"
                    />
                  )}
                </>
              ) : (
                <EmptyRecords>
                  No mortality entries for this flock.
                </EmptyRecords>
              )}
            </AdminPanel>
          )
        }
      />
    </>
  );
}
