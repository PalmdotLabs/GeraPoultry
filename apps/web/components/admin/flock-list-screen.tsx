import Link from 'next/link';
import { ArrowRight, Bird } from 'lucide-react';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { AdministrativeHttpError } from '@/lib/server/admin-api';
import { listFarmSetup } from '@/lib/server/farm-lists';
import { readFlockOverview } from '@/lib/server/flock-overview';
import {
  flockHref,
  flockViewTitle,
  type FlockView,
} from '@/lib/flock-overview';
import { flockAge } from '@/lib/shed-metrics';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardFooter } from '@/components/ui/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { FarmListPagination } from './farm-list-controls';
import { FlockActions } from './flock-actions';
import { FlockRetry } from './flock-retry';
import { RegisterFlockLink } from './flock-register-link';

const arrivalDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const counts = new Intl.NumberFormat('en-IN');

export async function FlockListScreen({
  supabase,
  canReadSetup,
  canRegister,
  canReadHenDay,
  canRecordMortality,
  canRecordMovement,
  canRecordStage,
  canRecordVaccination,
  view,
  today,
  page,
}: {
  supabase: AuthenticatedSession['supabase'];
  canReadSetup: boolean;
  canRegister: boolean;
  canReadHenDay: boolean;
  canRecordMortality: boolean;
  canRecordMovement: boolean;
  canRecordStage: boolean;
  canRecordVaccination: boolean;
  view: FlockView;
  today: string;
  page: number;
}) {
  const [list, breeds, sheds] = await Promise.allSettled([
    readFlockOverview(supabase, { page, view, today }),
    canReadSetup ? listFarmSetup(supabase, 'breeds') : [],
    canReadSetup ? listFarmSetup(supabase, 'sheds') : [],
  ]);
  if (list.status === 'rejected') {
    if (
      list.reason instanceof AdministrativeHttpError &&
      list.reason.status === 403
    ) {
      return (
        <Alert>
          <AlertTitle>Flock read access required</AlertTitle>
          <AlertDescription>
            Ask an administrator for permission to view flock operations.
          </AlertDescription>
        </Alert>
      );
    }
    return (
      <FlockRetry
        title={`Could not load ${flockViewTitle(view).toLowerCase()}`}
        message="Try loading the flock overview again."
      />
    );
  }

  const { flocks, total, perPage } = list.value;
  const breedNames = new Map(
    breeds.status === 'fulfilled'
      ? breeds.value.map(({ id, name }) => [id, name])
      : [],
  );
  const shedNames = new Map(
    sheds.status === 'fulfilled'
      ? sheds.value.map(({ id, name }) => [id, name])
      : [],
  );
  const title = flockViewTitle(view);

  return (
    <section
      aria-labelledby="flock-view-heading"
      className="grid min-w-0 gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="flock-view-heading" className="text-lg font-semibold">
          {title}
        </h2>
        <Badge variant="secondary" aria-label={`${total} flocks in this view`}>
          {counts.format(total)} {total === 1 ? 'flock' : 'flocks'}
        </Badge>
      </div>

      {flocks.length > 0 &&
        (breeds.status === 'rejected' || sheds.status === 'rejected') && (
          <FlockRetry
            title="Some names could not be loaded"
            message="Cards show record IDs where a breed or shed name is unavailable."
          />
        )}

      {flocks.length === 0 ? (
        <Empty className="min-h-64 border bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12 rounded-xl">
              <Bird aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {total
                ? `No ${title.toLowerCase()} on this page`
                : `No ${title.toLowerCase()}`}
            </EmptyTitle>
            <EmptyDescription>
              {total
                ? 'Return to the first page in this view.'
                : view === 'current'
                  ? 'Arrived flocks with live birds will appear here.'
                  : view === 'past'
                    ? 'Arrived flocks with no live birds remaining will appear here.'
                    : 'Future-dated flock registrations will appear here.'}
            </EmptyDescription>
          </EmptyHeader>
          {total > 0 ? (
            <EmptyContent>
              <Button asChild variant="outline">
                <Link href={flockHref(view)}>Go to first page</Link>
              </Button>
            </EmptyContent>
          ) : (
            view === 'current' &&
            canRegister && (
              <EmptyContent>
                <RegisterFlockLink />
              </EmptyContent>
            )
          )}
        </Empty>
      ) : (
        <>
          <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-2">
            {flocks.map((flock) => {
              const headingId = `flock-${flock.id}`;
              const arrivalLabel = view === 'upcoming' ? 'Arrives' : 'Arrived';
              const age = flockAge(
                {
                  arrival_date: flock.arrivalDate,
                  age_at_arrival: flock.ageAtArrival,
                  age_unit: flock.ageUnit,
                },
                today,
              );
              return (
                <Card
                  asChild
                  key={flock.id}
                  className="@container/flock min-w-0 gap-0 overflow-hidden rounded-2xl py-0"
                >
                  <article aria-labelledby={headingId}>
                    <header className="flex min-w-0 items-start justify-between gap-3 border-b px-4 py-4">
                      <div className="min-w-0">
                        <h3
                          id={headingId}
                          className="text-lg font-semibold wrap-anywhere"
                        >
                          {flock.batchCode}
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground wrap-anywhere">
                          {breedNames.get(flock.breedId) ?? flock.breedId}
                        </p>
                      </div>
                      <Badge
                        variant={flock.currentStage ? 'secondary' : 'outline'}
                        className="max-w-40 whitespace-normal text-left leading-4"
                      >
                        {flock.currentStage ?? 'Stage not recorded'}
                      </Badge>
                    </header>

                    <div className="grid @min-[24rem]/flock:grid-cols-[minmax(8rem,0.65fr)_minmax(0,1.35fr)]">
                      <div className="flex items-baseline gap-3 border-b bg-muted/25 px-4 py-4 @min-[24rem]/flock:block @min-[24rem]/flock:border-r @min-[24rem]/flock:border-b-0">
                        <p className="text-4xl font-semibold tracking-tight tabular-nums">
                          {flock.liveBirdCount.toLocaleString('en-IN')}
                        </p>
                        <p className="text-sm font-medium text-muted-foreground @min-[24rem]/flock:mt-1">
                          Live birds
                        </p>
                      </div>
                      <div className="min-w-0 px-4 py-4">
                        <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                          Current sheds
                        </h4>
                        {flock.placements.length ? (
                          <ul className="mt-2 flex list-none flex-wrap gap-2 p-0">
                            {flock.placements.map(
                              ({ shedId, liveBirdCount }) => (
                                <li
                                  key={shedId}
                                  className="flex min-w-0 items-baseline gap-2 rounded-lg bg-muted/60 px-2.5 py-1.5 text-sm"
                                >
                                  <span className="min-w-0 wrap-anywhere">
                                    {shedNames.get(shedId) ?? shedId}
                                  </span>
                                  <span className="shrink-0 font-semibold tabular-nums">
                                    {counts.format(liveBirdCount)}
                                  </span>
                                </li>
                              ),
                            )}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm text-muted-foreground">
                            No sheds with live birds.
                          </p>
                        )}
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 border-t text-sm">
                      <div className="min-w-0 px-4 py-3">
                        <dt className="text-xs font-medium text-muted-foreground">
                          {arrivalLabel}
                        </dt>
                        <dd className="mt-1 font-medium">
                          <time dateTime={flock.arrivalDate}>
                            {arrivalDate.format(new Date(flock.arrivalDate))}
                          </time>
                        </dd>
                      </div>
                      <div className="min-w-0 border-l px-4 py-3">
                        <dt className="text-xs font-medium text-muted-foreground">
                          {view === 'current'
                            ? 'Current age'
                            : view === 'past'
                              ? 'Original housed'
                              : 'Age at arrival'}
                        </dt>
                        <dd className="mt-1 font-medium tabular-nums wrap-anywhere">
                          {view === 'current'
                            ? age
                            : view === 'past'
                              ? counts.format(flock.birdsHoused)
                              : `${flock.ageAtArrival} ${
                                  flock.ageAtArrival === 1
                                    ? flock.ageUnit.slice(0, -1)
                                    : flock.ageUnit
                                }`}
                        </dd>
                      </div>
                    </dl>

                    <CardFooter className="flex-wrap justify-between gap-2 border-t px-4 py-3">
                      <Button asChild size="sm">
                        <Link
                          href={`/flocks/${flock.id}/mortality`}
                          aria-label={`View flock ${flock.batchCode}`}
                        >
                          View flock <ArrowRight aria-hidden="true" />
                        </Link>
                      </Button>
                      <FlockActions
                        flockId={flock.id}
                        batchCode={flock.batchCode}
                        canReadHenDay={canReadHenDay}
                        canRecordMortality={canRecordMortality}
                        canRecordMovement={canRecordMovement}
                        canRecordStage={canRecordStage}
                        canRecordVaccination={canRecordVaccination}
                      />
                    </CardFooter>
                  </article>
                </Card>
              );
            })}
          </div>
          {(total > perPage || page > 1) && (
            <FarmListPagination
              path={flockHref(view)}
              page={page}
              perPage={perPage}
              total={total}
              label={`${title} pages`}
            />
          )}
        </>
      )}
    </section>
  );
}
