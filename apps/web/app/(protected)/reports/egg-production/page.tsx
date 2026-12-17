import { ReportDownload } from '@/components/admin/report-download';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFeedback } from '@/components/admin/form-feedback';
import {
  FarmListPagination,
  FarmListRetry,
} from '@/components/admin/farm-list-controls';
import { AdminTable } from '@/components/admin/admin-table';
import { AdminPanel } from '@/components/admin/admin-panel';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { ReportRangeForm } from '@/components/admin/report-range-form';
import {
  reportRangeParams,
  resolveReportRange,
} from '@/lib/server/report-date';
import { farmListPage, listPageSize } from '@/lib/server/farm-lists';
import { getAdminAccess } from '@/components/admin/server-access';
import { eggProductionReportSchema } from '@poultry/validation';

export const metadata: Metadata = { title: 'Egg production' };
const path = '/reports/egg-production';

const counts = [
  ['good_egg_count', 'Good'],
  ['cracked_egg_count', 'Cracked or broken'],
  ['dirty_egg_count', 'Dirty or stained'],
  ['total_egg_count', 'Total eggs'],
] as const;

function formatCount(value: string) {
  return BigInt(value).toLocaleString('en-IN');
}

export default async function EggProductionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['date', 'from', 'to', 'page']) {
    if (typeof input[key] === 'string') query.set(key, input[key]);
  }
  const access = await getAdminAccess(
    'eggs.collection.read',
    query.size ? `${path}?${query}` : path,
  );
  const header = (
    <PageHeader
      title="Egg production"
      description="Review daily counts by shed, grade and egg quality for a selected period."
      actions={
        <WorkspaceAction href="/egg-collections">
          Egg collection
        </WorkspaceAction>
      }
    />
  );
  if (
    access.status !== 'allowed' ||
    !access.session.permissions.includes('farm.setup.read')
  ) {
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  }

  const { from, to, valid } = resolveReportRange(input);
  const requestedPage = farmListPage(input.page);
  const page =
    (requestedPage - 1) * listPageSize <= 2_147_483_647 ? requestedPage : 1;
  const pagePath = `${path}?${reportRangeParams(from, to)}`;
  const response =
    valid && from && to
      ? await access.supabase
          .rpc('get_egg_production_report', {
            p_from: from,
            p_to: to,
            p_offset: (page - 1) * listPageSize,
          })
          .single()
      : null;
  const parsed =
    response &&
    !response.error &&
    eggProductionReportSchema.safeParse(response.data);
  const report = parsed && parsed.success ? parsed.data : null;

  return (
    <>
      {header}
      <AdminPanel aria-label="Egg production filters">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <ReportRangeForm path={path} from={from} to={to} />
          {report && <ReportDownload path={path} filters={{ from, to }} />}
        </div>
        {!valid && (
          <FormFeedback tone="error">
            Choose valid start and end dates in order.
          </FormFeedback>
        )}
        {response && !report && (
          <FarmListRetry
            title="Could not load egg production"
            message="Try loading the report again."
          />
        )}
      </AdminPanel>
      {report && (
        <AdminPanel aria-label="Egg production results">
          <h2 className="text-lg font-semibold">Period totals</h2>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4 tabular-nums">
            {counts.map(([key, label], index) => (
              <div
                key={key}
                className="metric-tile"
                data-tone={[undefined, 'clay', 'gold', 'blue'][index]}
              >
                <dt className="text-sm">{label}</dt>
                <dd className="text-2xl font-semibold">
                  {formatCount(report[key])}
                </dd>
              </div>
            ))}
          </dl>
          {report.entries.length ? (
            <>
              <AdminTable className="tabular-nums">
                <TableCaption className="sr-only">
                  Daily egg production by shed and grade
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    {[
                      'Date',
                      'Shed',
                      'Grade',
                      ...counts.map(([, label]) => label),
                      'Records',
                    ].map((label) => (
                      <TableHead scope="col" key={label}>
                        {label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.entries.map((row) => (
                    <TableRow
                      key={`${row.collection_date}-${row.shed_id}-${row.grade_id}`}
                    >
                      <TableHead scope="row">{row.collection_date}</TableHead>
                      <TableCell>{row.shed_name}</TableCell>
                      <TableCell>{row.grade_name}</TableCell>
                      {counts.map(([key]) => (
                        <TableCell key={key}>{formatCount(row[key])}</TableCell>
                      ))}
                      <TableCell>
                        <Link
                          className="text-primary underline underline-offset-4"
                          href={`/egg-collections?${new URLSearchParams({ date: row.collection_date, shed: row.shed_id, grade: row.grade_id, from: from ?? row.collection_date, to: to ?? row.collection_date, reportPage: String(page) })}`}
                        >
                          View collections
                          <span className="sr-only">
                            {' '}
                            for {row.shed_name}, {row.grade_name} on{' '}
                            {row.collection_date}
                          </span>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </AdminTable>
              <FarmListPagination
                path={pagePath}
                page={page}
                perPage={listPageSize}
                total={Number(report.row_count)}
                label="Egg production pages"
              />
            </>
          ) : report.row_count === '0' ? (
            <EmptyRecords>
              No egg collections were recorded in this period.
            </EmptyRecords>
          ) : (
            <EmptyRecords>
              <p>No results on this page.</p>
              <WorkspaceAction href={pagePath}>
                Go to first page
              </WorkspaceAction>
            </EmptyRecords>
          )}
        </AdminPanel>
      )}
    </>
  );
}
