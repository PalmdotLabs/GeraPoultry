import { readFlockStages } from '@/lib/server/flock-details';
import { readAdminData } from '@/lib/server/admin-read';
import { FlockRecordHeading } from '@/components/admin/flock-record-heading';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  StageForm,
  VaccinationForm,
} from '@/components/admin/flock-health-form';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Flock health' };

export default async function FlockHealthPage({
  params,
  searchParams,
}: {
  searchParams: Promise<{ dose?: string }>;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { dose: requested } = await searchParams;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    notFound();
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(`/flocks/${id}/health`)}`);
  if (
    access.status === 'forbidden' ||
    !access.session.permissions.includes('flocks.read')
  ) {
    return (
      <>
        <PageHeader
          title="Flock health"
          description="Review stages and vaccination records."
        />
        <AdminForbiddenState permission="flocks.read" />
      </>
    );
  }

  const { supabase, session } = access;
  const today = currentFarmDate();
  const [flock, stages, vaccines, schedule, history, sheds] = await Promise.all(
    [
      supabase.from('flocks').select('batch_code').eq('id', id).maybeSingle(),
      readAdminData(
        () => readFlockStages(supabase, id, 50),
        'Try loading the flock stages again.',
      ),
      supabase.from('vaccines').select('id,name').order('name'),
      supabase.rpc('get_flock_vaccine_schedule', {
        p_flock_id: id,
        p_as_of: today,
      }),
      supabase
        .from('vaccinations')
        .select('id,shed_id,vaccine_id,vaccination_date,remarks')
        .eq('flock_id', id)
        .order('vaccination_date', { ascending: false })
        .order('id')
        .limit(50),
      session.permissions.includes('farm.setup.read')
        ? supabase
            .from('flock_placements')
            .select('sheds(id,name)')
            .eq('flock_id', id)
        : Promise.resolve({ data: [], error: null }),
    ],
  );
  const back = (
    <Button asChild variant="outline">
      <Link href={`/flocks/${id}/mortality`}>Back to live counts</Link>
    </Button>
  );
  if (
    flock.error ||
    !stages.data ||
    vaccines.error ||
    schedule.error ||
    history.error ||
    sheds.error
  ) {
    return (
      <>
        <PageHeader
          title="Flock health"
          description="Review stages and vaccination records."
          actions={back}
        />
        <FarmListRetry
          title="Could not load flock health records"
          message="Try loading these records again."
        />
      </>
    );
  }
  if (!flock.data) notFound();

  const shedRecords = sheds.data.flatMap(({ sheds: shed }) =>
    shed ? [shed] : [],
  );
  const vaccineNames = new Map(vaccines.data.map(({ id, name }) => [id, name]));
  const shedNames = new Map(shedRecords.map(({ id, name }) => [id, name]));
  const reminders = schedule.data.filter(
    ({ reminder_visible, due_date }) => reminder_visible && due_date,
  );
  return (
    <>
      <FlockRecordHeading
        flockId={id}
        batch={flock.data.batch_code}
        section="health"
        canReadHenDay={session.permissions.includes('eggs.collection.read')}
      />
      <div className="grid min-w-0 gap-4">
        {reminders.length > 0 && (
          <AdminPanel>
            <h2 className="text-lg font-semibold tracking-tight">
              Your vaccination reminders
            </h2>
            <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
              {reminders.map((dose) => (
                <li key={dose.id}>
                  {dose.vaccine_name} · {dose.dose_label} ·{' '}
                  {dose.due_date < today ? 'Overdue since' : 'Due'}{' '}
                  {dose.due_date}
                </li>
              ))}
            </ul>
          </AdminPanel>
        )}
        <AdminPanel id="flock-stage-history">
          <h2 className="text-lg font-semibold tracking-tight">
            Current stage
          </h2>
          <p>{stages.data[0]?.stage ?? 'No stage recorded.'}</p>
          {session.permissions.includes('flocks.stage.create') && (
            <div className="max-w-sm">
              <StageForm flockId={id} />
            </div>
          )}
          {stages.data.length > 0 && (
            <>
              <h3 className="text-sm font-semibold">Recent stage history</h3>
              <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
                {stages.data.map(({ id, stage, recorded_at }) => (
                  <li key={id}>
                    {stage} ·{' '}
                    <time dateTime={recorded_at}>
                      {new Intl.DateTimeFormat('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(recorded_at))}
                    </time>
                  </li>
                ))}
              </ul>
            </>
          )}
        </AdminPanel>
        <AdminPanel>
          <h2 className="text-lg font-semibold tracking-tight">
            Vaccination schedule
          </h2>
          {schedule.data.length === 0 ? (
            <EmptyRecords>No vaccine doses have been configured.</EmptyRecords>
          ) : (
            <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
              {schedule.data.map((dose) => (
                <li key={dose.id}>
                  <strong>
                    {dose.vaccine_name} · {dose.dose_label}
                  </strong>{' '}
                  {dose.vaccination_date
                    ? `Recorded ${dose.vaccination_date}`
                    : dose.due_date
                      ? `${dose.due_date < today ? 'Overdue since' : 'Due'} ${dose.due_date}`
                      : 'Due date unavailable'}
                  {!dose.vaccination_date &&
                    session.permissions.includes(
                      'flocks.vaccination.create',
                    ) && (
                      <Link
                        className="ml-2 font-semibold text-primary underline"
                        href={`/flocks/${id}/health?dose=${dose.id}#record-vaccination`}
                      >
                        Record this dose
                      </Link>
                    )}
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>
        {session.permissions.includes('flocks.vaccination.create') && (
          <AdminPanel id="record-vaccination">
            <h2 className="text-lg font-semibold tracking-tight">
              Record a vaccination
            </h2>
            {vaccines.data.length === 0 ? (
              <EmptyRecords>
                An administrator needs to add a vaccine first.
              </EmptyRecords>
            ) : (
              <VaccinationForm
                key={requested ?? 'new'}
                initialDose={requested}
                flockId={id}
                sheds={shedRecords}
                vaccines={vaccines.data}
                schedules={schedule.data.filter(
                  ({ vaccination_date }) => !vaccination_date,
                )}
              />
            )}
          </AdminPanel>
        )}
        <AdminPanel id="flock-vaccinations">
          <h2 className="text-lg font-semibold tracking-tight">
            Recent vaccinations
          </h2>
          {history.data.length === 0 ? (
            <EmptyRecords>No vaccinations recorded.</EmptyRecords>
          ) : (
            <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
              {history.data.map((entry) => (
                <li key={entry.id}>
                  {vaccineNames.get(entry.vaccine_id) ?? entry.vaccine_id} ·{' '}
                  {entry.vaccination_date}
                  {entry.shed_id &&
                    ` · ${shedNames.get(entry.shed_id) ?? entry.shed_id}`}
                  {entry.remarks && ` · ${entry.remarks}`}
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>
      </div>
    </>
  );
}
