import { FlockRecordHeading } from '@/components/admin/flock-record-heading';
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
  const [{ data, error }, counts, sheds, entries] = await Promise.all([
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
  ]);
  if (page > 1 && entries?.error?.code === 'PGRST103') redirect(path);
  if (error) throw new Error('Could not load the flock batch.');
  if (!data) notFound();
  const shedNames = new Map(sheds.data?.map(({ id, name }) => [id, name]));

  return (
    <>
      <FlockRecordHeading
        flockId={id}
        batch={data.batch_code}
        section="mortality"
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
      />
      {entries && (
        <AdminPanel aria-labelledby="mortality-correction-history">
          <h2
            id="mortality-correction-history"
            className="text-lg font-semibold"
          >
            Mortality entries
          </h2>
          {entries.error ? (
            <FarmListRetry
              title="Could not load mortality entries"
              message="Try loading these records again."
            />
          ) : entries.data.length ? (
            <>
              <ul className="grid gap-2">
                {entries.data.map((entry) => {
                  const effectiveCount =
                    entry.corrected_bird_count ?? entry.bird_count;
                  return (
                    <li
                      key={entry.id}
                      className="grid gap-2 rounded-lg border p-3"
                    >
                      <p className="text-sm font-semibold">
                        {entry.recorded_date} ·{' '}
                        {shedNames.get(entry.shed_id) ??
                          entry.shed_id.slice(0, 8)}{' '}
                        · {effectiveCount}{' '}
                        {effectiveCount === 1 ? 'bird' : 'birds'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Entry {entry.id.slice(0, 8)}
                        {entry.correction_version > 0 &&
                          ` · Originally recorded as ${entry.bird_count}`}
                      </p>
                      <details>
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
              <FarmListPagination
                path={path}
                page={page}
                perPage={listPageSize}
                total={entries.count ?? 0}
                label="Mortality entry pages"
              />
            </>
          ) : (
            <EmptyRecords>No mortality entries for this flock.</EmptyRecords>
          )}
        </AdminPanel>
      )}
    </>
  );
}
