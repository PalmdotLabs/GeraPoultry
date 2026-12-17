import { ReportDownload } from '@/components/admin/report-download';
import type { Metadata } from 'next';
import Link from 'next/link';
import { flockMortalityReportSchema } from '@poultry/validation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { AdminTable } from '@/components/admin/admin-table';
import { EmptyRecords } from '@/components/admin/empty-records';
import {
  FarmListPagination,
  FarmListRetry,
} from '@/components/admin/farm-list-controls';
import { FormFeedback } from '@/components/admin/form-feedback';
import { PageHeader } from '@/components/admin/page-header';
import { ReportRangeForm } from '@/components/admin/report-range-form';
import { getAdminAccess } from '@/components/admin/server-access';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { farmListPage, listPageSize } from '@/lib/server/farm-lists';
import {
  reportRangeParams,
  resolveReportRange,
} from '@/lib/server/report-date';

export const metadata: Metadata = { title: 'Flock mortality' };
const path = '/reports/flock-mortality';

export default async function FlockMortalityReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  const { from, to, valid } = resolveReportRange(input);
  const requestedPage = farmListPage(input.page);
  const page =
    (requestedPage - 1) * listPageSize <= 2_147_483_647 ? requestedPage : 1;
  const params = reportRangeParams(from, to);
  const listPath = `${path}?${params}`;
  if (page > 1) params.set('page', String(page));
  const access = await getAdminAccess(
    'flocks.read',
    valid ? `${path}?${params}` : path,
  );
  const header = (
    <PageHeader
      title="Flock mortality"
      description="Review recorded losses by date, batch and shed."
      actions={<WorkspaceAction href="/flocks">Flocks</WorkspaceAction>}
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
  const response =
    valid && from && to
      ? await access.supabase
          .rpc('get_flock_mortality_report', {
            p_from: from,
            p_to: to,
            p_offset: (page - 1) * listPageSize,
          })
          .single()
      : null;
  const parsed =
    response &&
    !response.error &&
    flockMortalityReportSchema.safeParse(response.data);
  const report = parsed && parsed.success ? parsed.data : null;

  return (
    <>
      {header}
      <AdminPanel aria-label="Mortality report filters">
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
            title="Could not load flock mortality"
            message="Try loading the report again."
          />
        )}
      </AdminPanel>
      {report && (
        <AdminPanel aria-label="Mortality report results">
          <h2 className="text-lg font-semibold">Birds lost in this period</h2>
          <p className="text-2xl font-semibold tabular-nums">
            {BigInt(report.birds_lost).toLocaleString('en-IN')}
          </p>
          {report.entries.length ? (
            <>
              <AdminTable className="tabular-nums">
                <TableCaption className="sr-only">
                  Daily recorded mortality by flock and shed
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    {['Date', 'Batch', 'Shed', 'Birds lost'].map((label) => (
                      <TableHead key={label} scope="col">
                        {label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.entries.map((row) => (
                    <TableRow
                      key={`${row.recorded_date}-${row.flock_id}-${row.shed_id}`}
                    >
                      <TableCell>{row.recorded_date}</TableCell>
                      <TableHead scope="row">
                        <Link
                          className="text-primary underline underline-offset-4"
                          href={`/flocks/${row.flock_id}/mortality`}
                        >
                          {row.batch_code}
                          <span className="sr-only"> current live counts</span>
                        </Link>
                      </TableHead>
                      <TableCell>{row.shed_name}</TableCell>
                      <TableCell>
                        {BigInt(row.birds_lost).toLocaleString('en-IN')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </AdminTable>
              <FarmListPagination
                path={listPath}
                page={page}
                perPage={listPageSize}
                total={Number(report.row_count)}
                label="Flock mortality pages"
              />
            </>
          ) : report.row_count === '0' ? (
            <EmptyRecords>
              No mortality was recorded in this period.
            </EmptyRecords>
          ) : (
            <EmptyRecords>
              <p>No results on this page.</p>
              <WorkspaceAction href={listPath}>
                Go to first page
              </WorkspaceAction>
            </EmptyRecords>
          )}
        </AdminPanel>
      )}
    </>
  );
}
