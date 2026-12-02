import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import Link from 'next/link';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { AdministrativeHttpError } from '@/lib/server/admin-api';
import { readEggCollectionPage } from '@/lib/server/farm-lists';
import { AdminForbiddenState } from './admin-states';
import { FarmListPagination, FarmListRetry } from './farm-list-controls';

export async function EggCollectionListScreen({
  supabase,
  canReadSetup,
  page,
}: {
  supabase: AuthenticatedSession['supabase'];
  canReadSetup: boolean;
  page: number;
}) {
  let result;
  let namesUnavailable = false;
  try {
    try {
      result = await readEggCollectionPage(supabase, { page }, canReadSetup);
    } catch (error) {
      if (!canReadSetup) throw error;
      // A failed relationship lookup should still allow viewing the record IDs.
      result = await readEggCollectionPage(supabase, { page }, false);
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
    <AdminPanel  aria-labelledby="collection-list-heading">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
        <h2 className="text-lg font-semibold tracking-tight" id="collection-list-heading">Recorded collections</h2>
      </div>
      {namesUnavailable && (
        <FarmListRetry
          title="Could not load shed and grade names"
          message="Showing record IDs."
        />
      )}
      {collections.length === 0 ? (
        <EmptyRecords >
          <p>
            {total > 0
              ? 'No collections on this page.'
              : 'No egg collections recorded yet.'}
          </p>
          {total > 0 && (
            <Button asChild variant="outline"><Link  href="/egg-collections">
              Go to first page
            </Link></Button>
          )}
        </EmptyRecords>
      ) : (
        <>
          <div className="min-w-0 overflow-hidden rounded-lg border">
            <Table className="bg-card [&_thead]:bg-muted/50 tabular-nums min-w-full [&_td]:max-w-72">
              <TableCaption className="sr-only">
                Recorded egg counts by shed and quality
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Date</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Shed</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Shift</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Grade</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Good</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Cracked</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Dirty</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Total eggs</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {collections.map((row) => (
                  <TableRow key={row.id}>
                    <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">
                      <time dateTime={row.collectionDate}>
                        {row.collectionDate}
                      </time>
                    </TableHead>
                    <TableCell className="px-3 whitespace-normal wrap-anywhere">
                      {shedNames.get(row.shedId) ?? <code>{row.shedId}</code>}
                    </TableCell>
                    <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.shift}</TableCell>
                    <TableCell className="px-3 whitespace-normal wrap-anywhere">
                      {gradeNames.get(row.gradeId) ?? (
                        <code>{row.gradeId}</code>
                      )}
                    </TableCell>
                    <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.goodEggCount.toLocaleString('en-IN')}</TableCell>
                    <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.crackedEggCount.toLocaleString('en-IN')}</TableCell>
                    <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.dirtyEggCount.toLocaleString('en-IN')}</TableCell>
                    <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.totalEggCount.toLocaleString('en-IN')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <FarmListPagination
            path="/egg-collections"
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
