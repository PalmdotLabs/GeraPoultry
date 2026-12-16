import { dayLabel } from './format';
import { trays } from '@/lib/operations';
import { AdminTable } from '@/components/admin/admin-table';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Button } from '@/components/ui/button';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import Link from 'next/link';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { AdministrativeHttpError } from '@/lib/server/admin-api';
import {
  readEggCollectionPage,
  type EggCollectionSource,
} from '@/lib/server/farm-lists';
import { AdminForbiddenState } from './admin-states';
import { FarmListPagination, FarmListRetry } from './farm-list-controls';

export async function EggCollectionListScreen({
  supabase,
  canReadSetup,
  canReadFlocks,
  admin,
  page,
  source,
  listPath,
}: {
  supabase: AuthenticatedSession['supabase'];
  canReadSetup: boolean;
  canReadFlocks?: boolean;
  admin?: boolean;
  page: number;
  source?: EggCollectionSource;
  listPath: string;
}) {
  let result;
  let namesUnavailable = false;
  try {
    try {
      result = await readEggCollectionPage(
        supabase,
        { page, source },
        canReadSetup,
      );
    } catch (error) {
      if (!canReadSetup) throw error;
      // A failed relationship lookup should still allow viewing the record IDs.
      result = await readEggCollectionPage(supabase, { page, source }, false);
      namesUnavailable = true;
    }
  } catch (error) {
    if (error instanceof AdministrativeHttpError && error.status === 403)
      return <AdminForbiddenState permission="eggs.collection.read" />;
    return (
      <FarmListRetry
        title="Could not load egg collections"
        message="Try loading the list again."
      />
    );
  }
  const { list: data, shedNames, gradeNames } = result;
  const { collections, total, perPage } = data;
  const ids = [
    ...new Set(collections.flatMap((r) => (r.flockId ? [r.flockId] : []))),
  ];
  const flocks =
    canReadFlocks && ids.length
      ? await supabase.from('flocks').select('id,batch_code').in('id', ids)
      : null;
  const names = new Map(flocks?.data?.map((f) => [f.id, f.batch_code]));
  const reference = (id: string) =>
    admin ? (
      <Link
        href={'/corrections?kind=egg_collections&id=' + id}
        className="text-primary underline"
      >
        Review #{id.slice(0, 8)}
      </Link>
    ) : (
      '#' + id.slice(0, 8)
    );

  return (
    <AdminPanel aria-labelledby="collection-list-heading">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
        <h2
          className="text-lg font-semibold tracking-tight"
          id="collection-list-heading"
        >
          Recorded collections
        </h2>
      </div>
      {source && (
        <p className="text-sm text-muted-foreground">
          Source collections for {source.date}
          {shedNames.has(source.shed) && ` · ${shedNames.get(source.shed)}`}
          {gradeNames.has(source.grade) && ` · ${gradeNames.get(source.grade)}`}
        </p>
      )}
      {namesUnavailable && (
        <FarmListRetry
          title="Could not load shed and grade names"
          message="Showing record IDs."
        />
      )}
      {collections.length === 0 ? (
        <EmptyRecords>
          <p>
            {total > 0
              ? 'No collections on this page.'
              : source
                ? 'No collections match this report row.'
                : 'No egg collections recorded yet.'}
          </p>
          {total > 0 && (
            <Button asChild variant="outline">
              <Link href={listPath}>Go to first page</Link>
            </Button>
          )}
        </EmptyRecords>
      ) : (
        <>
          <ul className="grid gap-3 md:hidden">
            {collections.map((row) => (
              <li
                className="rounded-xl border p-3 text-sm wrap-anywhere"
                key={row.id}
              >
                <strong>
                  {row.totalEggCount.toLocaleString('en-IN')} eggs ·{' '}
                  {gradeNames.get(row.gradeId) ?? 'Grade unavailable'}
                </strong>
                <p>
                  {shedNames.get(row.shedId) ?? 'Shed unavailable'} ·{' '}
                  {dayLabel(row.collectionDate)} · {row.shift}
                </p>
                <p>
                  Good {row.goodEggCount} · Cracked {row.crackedEggCount} ·
                  Dirty {row.dirtyEggCount}
                </p>
                <p>
                  {row.flockId
                    ? (names.get(row.flockId) ??
                      'Flock #' + row.flockId.slice(0, 8))
                    : 'Shed only'}{' '}
                  · {reference(row.id)}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden min-w-0 overflow-hidden rounded-lg border md:block">
            <AdminTable className="tabular-nums">
              <TableCaption className="sr-only">
                Recorded egg counts by shed and quality
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Date</TableHead>
                  <TableHead scope="col">Shed</TableHead>
                  <TableHead scope="col">Shift</TableHead>
                  <TableHead scope="col">Grade</TableHead>
                  <TableHead scope="col">Good</TableHead>
                  <TableHead scope="col">Cracked</TableHead>
                  <TableHead scope="col">Dirty</TableHead>
                  <TableHead scope="col">Total eggs</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {collections.map((row) => (
                  <TableRow key={row.id}>
                    <TableHead scope="row">
                      <time dateTime={row.collectionDate}>
                        {dayLabel(row.collectionDate)}
                      </time>
                      <div className="text-xs">{reference(row.id)}</div>
                    </TableHead>
                    <TableCell>
                      {shedNames.get(row.shedId) ?? <code>{row.shedId}</code>}
                    </TableCell>
                    <TableCell>
                      {row.shift}
                      <div className="text-xs text-muted-foreground">
                        {row.flockId
                          ? (names.get(row.flockId) ??
                            'Flock #' + row.flockId.slice(0, 8))
                          : 'Shed only'}
                      </div>
                    </TableCell>
                    <TableCell>
                      {gradeNames.get(row.gradeId) ?? (
                        <code>{row.gradeId}</code>
                      )}
                    </TableCell>
                    <TableCell>
                      {row.goodEggCount.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell>
                      {row.crackedEggCount.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell>
                      {row.dirtyEggCount.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell>
                      {row.totalEggCount.toLocaleString('en-IN')}
                      <div className="text-xs">{trays(row.totalEggCount)}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </AdminTable>
          </div>
          <FarmListPagination
            path={listPath}
            label="Egg collection pages"
            page={data.page}
            perPage={perPage}
            total={total}
          />
        </>
      )}
    </AdminPanel>
  );
}
