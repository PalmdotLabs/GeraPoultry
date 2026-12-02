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
  page,
  source,
  listPath,
}: {
  supabase: AuthenticatedSession['supabase'];
  canReadSetup: boolean;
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
          <div className="min-w-0 overflow-hidden rounded-lg border">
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
                        {row.collectionDate}
                      </time>
                    </TableHead>
                    <TableCell>
                      {shedNames.get(row.shedId) ?? <code>{row.shedId}</code>}
                    </TableCell>
                    <TableCell>{row.shift}</TableCell>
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
