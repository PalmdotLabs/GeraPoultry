import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { flockBatchCodeFromUuid } from '@poultry/domain';
import { AdminPanel } from '@/components/admin/admin-panel';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { EggCollectionForm } from '@/components/admin/egg-collection-form';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { FeedShedMovementForm } from '@/components/admin/feed-distribution-forms';
import {
  FlockArrivalForm,
  FlockPurchaseFields,
} from '@/components/admin/flock-arrival-form';
import {
  StageForm,
  VaccinationForm,
} from '@/components/admin/flock-health-form';
import { FlockMortalityScreen } from '@/components/admin/flock-mortality-screen';
import { FlockMovementsScreen } from '@/components/admin/flock-movements-screen';
import { getAdminAccess } from '@/components/admin/server-access';
import { Button } from '@/components/ui/button';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup } from '@/lib/server/farm-lists';
import {
  readFlockLiveCounts,
  readFlockStages,
} from '@/lib/server/flock-details';
import { currentFarmDate, resolveReportRange } from '@/lib/server/report-date';
import {
  readShedBirds,
  readShedData,
  readSheds,
  type Shed,
  type BirdRow,
} from '@/lib/server/shed-operations';
import {
  availableShedActions,
  shedActions,
  shedOperationHref,
  type ShedAction,
} from '@/lib/shed-actions';
import { sectionHref, ShedLink } from './shed-operations-ui';

export type ShedActionQuery = {
  operation?: string | string[];
  shed?: string | string[];
  batch?: string | string[];
  scope?: string | string[];
  from?: string | string[];
  to?: string | string[];
};

type Access = Extract<
  Awaited<ReturnType<typeof getAdminAccess>>,
  { status: 'allowed' }
>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function ShedActionWorkspace({
  query,
}: {
  query: ShedActionQuery;
}) {
  const action = shedActions.find(({ id }) => id === query.operation);
  if (query.operation !== undefined && !action) notFound();
  if (
    query.shed !== undefined &&
    (typeof query.shed !== 'string' || !uuid.test(query.shed))
  )
    notFound();
  if (
    query.batch !== undefined &&
    (typeof query.batch !== 'string' || !uuid.test(query.batch))
  )
    notFound();

  const parsed = resolveReportRange(query);
  const range =
    (query.from || query.to) && parsed.valid && parsed.from && parsed.to
      ? { from: parsed.from, to: parsed.to }
      : null;
  const shedId = query.shed?.toLowerCase();
  const batchId = query.batch?.toLowerCase();
  const scope =
    query.scope === 'shed' || query.scope === 'flock' ? query.scope : undefined;
  const path = shedOperationHref(
    { operation: action?.id, shed: shedId, batch: batchId, scope },
    range,
  );
  const access = await getAdminAccess('farm.setup.read', path);
  if (access.status !== 'allowed')
    return <AdminForbiddenState permission="farm.setup.read" />;
  const { permissions, roles } = access.session;
  const actions = availableShedActions(permissions);
  if (action && !actions.some(({ id }) => id === action.id))
    return <AdminForbiddenState permission={action.permission} />;

  const sheds = await readShedData(readSheds(access.supabase));
  if (sheds === 'error')
    return (
      <FarmListRetry
        title="Could not load sheds"
        message="Reload to try again."
      />
    );
  const shed = sheds.find(({ id }) => id === shedId);
  if (shedId && !shed) notFound();

  const detailSection =
    action?.id === 'feed'
      ? 'Feed'
      : action?.id === 'eggs'
        ? 'Eggs'
        : action?.id === 'vaccination'
          ? 'Vaccinations'
          : action?.requiresFlock
            ? 'Birds'
            : 'Overview';
  const back = shed
    ? sectionHref(`/sheds/${shed.id}`, range, detailSection)
    : sectionHref('/sheds', range, 'Overview');
  const isAdmin = roles.some(({ code }) => code === 'admin');
  const needsBatch =
    action?.requiresFlock ||
    (action?.id === 'vaccination' && scope === 'flock');
  const heading = action?.title ?? 'Shed operations';
  const batches =
    shed &&
    (needsBatch || action?.id === 'eggs') &&
    permissions.includes('flocks.read')
      ? await readShedData(readShedBirds(access.supabase, shed.id))
      : [];
  const selected = Array.isArray(batches)
    ? batches.find(({ flock_id }) => flock_id === batchId)
    : undefined;

  let content: ReactNode;
  if (!action) {
    content = (
      <div className="grid gap-3 sm:grid-cols-2">
        {actions.map(({ id, title, description }) => (
          <ActionChoice
            key={id}
            title={title}
            blurb={description}
            href={shedOperationHref({ operation: id, shed: shed?.id }, range)}
          />
        ))}
        {isAdmin && (
          <ActionChoice
            title="Add shed"
            href="/farm-setup/sheds?entry=new"
            blurb="Make a shed available in farm records."
          />
        )}
        {actions.length === 0 && !isAdmin && (
          <p className="text-sm text-muted-foreground">
            This account can view sheds. Recording operations requires
            additional access.
          </p>
        )}
      </div>
    );
  } else if (!shed) {
    if (sheds.length === 0) {
      content = (
        <AdminPanel>
          <p>No sheds are configured.</p>
          {isAdmin && (
            <ShedLink href="/farm-setup/sheds?entry=new">Add a shed</ShedLink>
          )}
        </AdminPanel>
      );
    } else {
      content = (
        <AdminPanel className="max-w-xl">
          <h2 className="text-lg font-semibold">
            {action.id === 'transfer'
              ? 'Choose the source shed'
              : 'Choose a shed'}
          </h2>
          <ul className="grid gap-2">
            {sheds.map(({ id, name }) => (
              <li key={id}>
                <ActionChoice
                  title={name}
                  href={shedOperationHref(
                    { operation: action.id, shed: id, scope },
                    range,
                  )}
                />
              </li>
            ))}
          </ul>
        </AdminPanel>
      );
    }
  } else if (action.id === 'vaccination' && !scope) {
    content = (
      <div className="grid gap-3 sm:grid-cols-2">
        <ActionChoice
          title="Shed vaccination"
          blurb="Record the vaccination against this shed."
          href={shedOperationHref(
            { operation: action.id, shed: shed.id, scope: 'shed' },
            range,
          )}
        />
        <ActionChoice
          title="Flock vaccination"
          blurb="Record a flock vaccination in this shed, with an optional scheduled dose."
          href={shedOperationHref(
            { operation: action.id, shed: shed.id, scope: 'flock' },
            range,
          )}
        />
      </div>
    );
  } else if (batches === 'error') {
    content = (
      <FarmListRetry
        title="Could not load flocks in this shed"
        message="Reload the shed’s flock list to continue."
      />
    );
  } else if (needsBatch && !selected) {
    const candidates =
      action.id === 'vaccination'
        ? batches
        : batches.filter(({ live_bird_count }) => live_bird_count > 0);
    content = (
      <AdminPanel className="max-w-xl">
        <h2 className="text-lg font-semibold">Choose a flock in {shed.name}</h2>
        {batchId && (
          <p role="alert" className="text-sm text-muted-foreground">
            That flock has no recorded placement in this shed.
          </p>
        )}
        {candidates.length > 0 ? (
          <ul className="grid gap-2">
            {candidates.map((row) => (
              <li key={row.flock_id}>
                <ActionChoice
                  title={row.flocks?.batch_code ?? 'Flock'}
                  blurb={`${row.live_bird_count.toLocaleString('en-IN')} live birds`}
                  href={shedOperationHref(
                    {
                      operation: action.id,
                      shed: shed.id,
                      batch: row.flock_id,
                      scope,
                    },
                    range,
                  )}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            No eligible flocks are recorded in this shed.
          </p>
        )}
      </AdminPanel>
    );
  } else {
    content = (
      <ShedActionForm
        {...{
          access,
          action: action.id,
          shed,
          sheds,
          selected,
          batches,
          path,
          back,
        }}
      />
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-[1080px] min-w-0 gap-5">
      <header className="grid gap-3 border-b pb-5">
        <nav
          className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
          aria-label="Breadcrumb"
        >
          <ShedLink href={sectionHref('/sheds', range, 'Overview')}>
            Sheds
          </ShedLink>
          {shed && (
            <>
              {' '}
              / <ShedLink href={back}>{shed.name}</ShedLink>
            </>
          )}
          {action && (
            <>
              {' '}
              /{' '}
              <ShedLink href={shedOperationHref({ shed: shed?.id }, range)}>
                Operations
              </ShedLink>
            </>
          )}
        </nav>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight">{heading}</h1>
            {(shed || selected) && (
              <p className="mt-1 text-sm text-muted-foreground">
                {shed?.name}
                {selected?.flocks?.batch_code &&
                  ` · Flock ${selected.flocks.batch_code}`}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {action && shed && (
              <Button asChild variant="ghost">
                <Link href={shedOperationHref({ operation: action.id }, range)}>
                  Change shed
                </Link>
              </Button>
            )}
            {action && shed && selected && (
              <Button asChild variant="ghost">
                <Link
                  href={shedOperationHref(
                    { operation: action.id, shed: shed.id, scope },
                    range,
                  )}
                >
                  Change flock
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={back}>{shed ? 'Back to shed' : 'Back to sheds'}</Link>
            </Button>
          </div>
        </div>
      </header>
      {content}
    </div>
  );
}

function ActionChoice({
  title,
  blurb,
  href,
}: {
  title: string;
  blurb?: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex h-full min-w-0 items-center justify-between gap-4 rounded-xl border bg-card p-4 text-card-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="min-w-0">
        <span className="block wrap-anywhere font-semibold">{title}</span>
        {blurb && (
          <span className="mt-1 block text-sm text-muted-foreground">
            {blurb}
          </span>
        )}
      </span>
      <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
    </Link>
  );
}

async function ShedActionForm({
  access,
  action,
  shed,
  sheds,
  selected,
  batches,
  path,
  back,
}: {
  access: Access;
  action: ShedAction;
  shed: Shed;
  sheds: Shed[];
  selected?: BirdRow;
  batches: BirdRow[];
  path: string;
  back: string;
}) {
  const { supabase, session } = access;
  const flockId = selected?.flock_id;
  const isAdmin = session.roles.some(({ code }) => code === 'admin');
  const retry = (
    <FarmListRetry
      title="Could not load form options"
      message="Reload to try again."
    />
  );
  if (action === 'transfer' || action === 'mortality') {
    if (!flockId) return null;
    const countsResult = await readAdminData(
      () => readFlockLiveCounts(supabase, flockId),
      'Reload the live bird counts.',
    );
    const shedsResult = { data: sheds, error: null, forbidden: false } as const;
    return action === 'transfer' ? (
      <FlockMovementsScreen
        flockId={flockId}
        sourceShed={shed}
        countsResult={countsResult}
        shedsResult={shedsResult}
        canMove
        canReadSetup
        returnTo={path}
      />
    ) : (
      <FlockMortalityScreen
        flockId={flockId}
        sourceShed={shed}
        countsResult={countsResult}
        shedsResult={shedsResult}
        canRecord
        returnTo={path}
      />
    );
  }

  if (action === 'feed') {
    const { data, error } = await supabase
      .from('feed_formulas')
      .select('id,name')
      .order('name');
    if (error) return retry;
    if (!data.length)
      return (
        <AdminPanel>
          <p className="text-sm text-muted-foreground">
            Set up a feed formula before moving feed into or out of this shed.
          </p>
          {session.permissions.includes('feed.formulas.manage') && (
            <ShedLink href="/feed-formulas">Manage feed formulas</ShedLink>
          )}
        </AdminPanel>
      );
    return (
      <AdminPanel>
        <FeedShedMovementForm
          formulas={data}
          sheds={sheds}
          fixedShed={shed}
          today={currentFarmDate()}
        />
      </AdminPanel>
    );
  }
  if (action === 'eggs') {
    const setupResult = await readAdminData(
      async (): Promise<[Shed[], Shed[]]> => [
        [shed],
        await listFarmSetup(supabase, 'egg_grades'),
      ],
      'Reload the shed and egg grades.',
    );
    const flocks = batches.flatMap((row) =>
      row.flocks
        ? [
            {
              id: row.flock_id,
              batchCode: row.flocks.batch_code,
              placements: [{ shedId: shed.id }],
            },
          ]
        : [],
    );
    return (
      <EggCollectionForm
        operator={session.user}
        setupResult={setupResult}
        flockResult={Promise.resolve({
          data: flocks,
          error: null,
          forbidden: false,
        })}
        fixedShed={shed}
        canManageSetup={isAdmin}
        returnTo={path}
      />
    );
  }
  if (action === 'vaccination') {
    const [vaccines, schedule] = await Promise.all([
      supabase.from('vaccines').select('id,name').order('name'),
      flockId
        ? supabase.rpc('get_flock_vaccine_schedule', {
            p_flock_id: flockId,
            p_as_of: currentFarmDate(),
          })
        : null,
    ]);
    if (vaccines.error || schedule?.error) return retry;
    return (
      <AdminPanel>
        {vaccines.data.length ? (
          <VaccinationForm
            flockId={flockId}
            fixedShed={shed}
            sheds={[shed]}
            vaccines={vaccines.data}
            schedules={schedule?.data.filter(
              ({ vaccination_date }) => !vaccination_date,
            )}
          />
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Set up a vaccine before recording a vaccination.
            </p>
            {isAdmin && (
              <ShedLink href="/settings/vaccinations">
                Vaccination settings
              </ShedLink>
            )}
          </>
        )}
      </AdminPanel>
    );
  }
  if (action === 'stage') {
    if (!flockId) return null;
    const stages = await readShedData(readFlockStages(supabase, flockId, 1));
    if (stages === 'error') return retry;
    return (
      <AdminPanel>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Current stage</h2>
          <p className="text-sm wrap-anywhere">
            {stages[0]?.stage ?? 'No stage recorded'}
          </p>
        </div>
        <div className="grid max-w-sm gap-3">
          <p className="text-sm text-muted-foreground">
            Stage changes apply to this flock across all sheds.
          </p>
          <StageForm flockId={flockId} />
        </div>
      </AdminPanel>
    );
  }

  const [breeds, suppliers] = await Promise.all([
    readShedData(listFarmSetup(supabase, 'breeds')),
    session.permissions.includes('purchases.create')
      ? supabase.from('suppliers').select('id,name').order('name')
      : null,
  ]);
  if (breeds === 'error') return retry;
  return breeds.length ? (
    <FlockArrivalForm
      initialBatchCode={flockBatchCodeFromUuid(crypto.randomUUID())}
      breeds={breeds}
      sheds={sheds}
      initialShedId={shed.id}
      returnTo={path}
      cancelHref={back}
      canReadFlock={session.permissions.includes('flocks.read')}
      canSetStage={session.permissions.includes('flocks.stage.create')}
    >
      {suppliers?.data?.length ? (
        <FlockPurchaseFields suppliers={suppliers.data} />
      ) : null}
    </FlockArrivalForm>
  ) : (
    <AdminPanel>
      <p>Add a breed before registering a flock.</p>
      {isAdmin && <ShedLink href="/farm-setup/breeds">Manage breeds</ShedLink>}
    </AdminPanel>
  );
}
