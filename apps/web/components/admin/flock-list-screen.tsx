import Link from 'next/link';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Bird,
  Warehouse,
} from 'lucide-react';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { AdministrativeHttpError } from '@/lib/server/admin-api';
import { listFlocks, listFarmSetup } from '@/lib/server/farm-lists';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FlockRetry } from './flock-retry';
import { RegisterFlockLink } from './flock-register-link';

const arrivalDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const counts = new Intl.NumberFormat('en-IN');
const pageHref = (page: number) =>
  page === 1 ? '/flocks' : `/flocks?page=${page}`;

export async function FlockListScreen({
  supabase,
  canReadSetup,
  canRegister,
  page,
}: {
  supabase: AuthenticatedSession['supabase'];
  canReadSetup: boolean;
  canRegister: boolean;
  page: number;
}) {
  const [list, breeds, sheds] = await Promise.allSettled([
    listFlocks(supabase, { page }),
    canReadSetup ? listFarmSetup(supabase, 'breeds') : [],
    canReadSetup ? listFarmSetup(supabase, 'sheds') : [],
  ]);
  if (list.status === 'rejected') {
    if (
      list.reason instanceof AdministrativeHttpError &&
      list.reason.status === 403
    )
      return (
        <Alert>
          <AlertTitle>Flock read access required</AlertTitle>
          <AlertDescription>
            Ask an administrator for permission to view arrivals.
          </AlertDescription>
        </Alert>
      );
    return (
      <FlockRetry
        title="Could not load flocks"
        message="Try loading arrivals again."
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

  return (
    <Card className="min-w-0 overflow-hidden rounded-2xl gap-0 py-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-3"
        >
          <span className="area-icon size-9">
            <Warehouse className="size-5" aria-hidden="true" />
          </span>
          Arrivals
        </CardTitle>
        <Badge variant="secondary">
          {counts.format(total)} {total === 1 ? 'flock' : 'flocks'}
        </Badge>
      </CardHeader>

      {flocks.length > 0 &&
        (breeds.status === 'rejected' || sheds.status === 'rejected') && (
          <CardContent className="px-5 pb-4">
            <FlockRetry
              title="Some names could not be loaded"
              message="Arrivals show record IDs where a breed or shed name is unavailable."
            />
          </CardContent>
        )}
      {flocks.length === 0 ? (
        <CardContent className="border-t p-0">
          <Empty className="min-h-60 items-start bg-gradient-to-br from-muted/40 to-transparent text-left">
            <EmptyHeader className="items-start text-left">
              <EmptyMedia variant="icon" className="size-12 rounded-xl">
                <Bird aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>
                {total ? 'No arrivals on this page' : 'No flock arrivals yet'}
              </EmptyTitle>
              {!total && canRegister && (
                <EmptyDescription>
                  Register an arriving batch to record its breed, bird count,
                  and shed placements.
                </EmptyDescription>
              )}
            </EmptyHeader>
            {total > 0 ? (
              <EmptyContent className="items-start">
                <Button asChild variant="outline">
                  <Link href="/flocks">Go to first page</Link>
                </Button>
              </EmptyContent>
            ) : (
              canRegister && (
                <EmptyContent className="items-start">
                  <RegisterFlockLink />
                </EmptyContent>
              )
            )}
          </Empty>
        </CardContent>
      ) : (
        <>
          <Table className="min-w-[600px] border-t">
            <TableCaption className="sr-only">
              Flock arrivals and initial shed placements
            </TableCaption>
            <TableHeader className="bg-muted/55">
              <TableRow>
                <TableHead scope="col" className="px-5">
                  Batch / breed
                </TableHead>
                <TableHead scope="col" className="px-4">
                  Arrival / age
                </TableHead>
                <TableHead scope="col" className="px-4 text-right">
                  Birds housed
                </TableHead>
                <TableHead scope="col" className="px-4">
                  Initial placement
                </TableHead>
                <TableHead scope="col" className="px-5 text-right">
                  Current counts
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {flocks.map((flock) => (
                <TableRow key={flock.id}>
                  <TableHead
                    scope="row"
                    className="max-w-60 px-5 py-3 whitespace-normal wrap-anywhere"
                  >
                    <span className="block font-semibold">
                      {flock.batchCode}
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {breedNames.get(flock.breedId) ?? flock.breedId}
                    </span>
                  </TableHead>
                  <TableCell className="px-4 py-3">
                    <time dateTime={flock.arrivalDate}>
                      {arrivalDate.format(new Date(flock.arrivalDate))}
                    </time>
                    <span className="block text-xs text-muted-foreground">
                      {flock.ageAtArrival}{' '}
                      {flock.ageAtArrival === 1
                        ? flock.ageUnit.slice(0, -1)
                        : flock.ageUnit}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 text-right font-semibold tabular-nums">
                    {counts.format(flock.birdsHoused)}
                  </TableCell>
                  <TableCell className="max-w-60 px-4 whitespace-normal">
                    <ul className="m-0 grid list-none gap-1 p-0 text-xs">
                      {flock.placements
                        .filter(({ birdCount }) => birdCount > 0)
                        .map(({ shedId, birdCount }) => (
                          <li
                            key={shedId}
                            className="w-fit rounded-md bg-muted/60 px-2 py-1 wrap-anywhere"
                          >
                            {shedNames.get(shedId) ?? shedId}
                            {' · '}
                            <span className="font-medium tabular-nums">
                              {counts.format(birdCount)}
                            </span>
                          </li>
                        ))}
                    </ul>
                  </TableCell>
                  <TableCell className="px-5 text-right">
                    <Button asChild variant="ghost" size="sm">
                      <Link
                        href={`/flocks/${flock.id}/mortality`}
                        aria-label={`Live counts for ${flock.batchCode}`}
                      >
                        Live counts <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {total > perPage && (
            <CardFooter className="justify-end border-t px-5 py-3">
              <nav
                className="flex flex-wrap items-center gap-2 text-sm"
                aria-label="Flock pages"
              >
                <span className="mr-2 text-muted-foreground">
                  Page {page} of {Math.ceil(total / perPage)}
                </span>
                {page > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(page - 1)} scroll={false}>
                      <ChevronLeft aria-hidden="true" /> Previous
                    </Link>
                  </Button>
                )}
                {page * perPage < total && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(page + 1)} scroll={false}>
                      Next <ChevronRight aria-hidden="true" />
                    </Link>
                  </Button>
                )}
              </nav>
            </CardFooter>
          )}
        </>
      )}
    </Card>
  );
}
