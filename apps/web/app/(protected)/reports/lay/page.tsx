import { ReportDownload } from '@/components/admin/report-download';
import Link from 'next/link';
import { layReportSchema } from '@poultry/validation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { FormFieldLabel } from '@/components/admin/form-layout';
import {
  period,
  PeriodFilters,
  PeriodTable,
  type PeriodInput,
  Metrics,
  selectStyle,
  uuid,
} from '@/components/admin/period-report';
import { getAdminAccess } from '@/components/admin/server-access';
import { CountEditor } from '@/components/admin/record-changes';

export default async function LayReport({
  searchParams,
}: {
  searchParams: Promise<PeriodInput>;
}) {
  const path = '/reports/lay';
  const access = await getAdminAccess('flocks.read', path);
  if (
    access.status !== 'allowed' ||
    !['eggs.collection.read', 'farm.setup.read'].every((code) =>
      access.session.permissions.includes(code),
    )
  )
    return <AdminForbiddenState />;
  const input = await searchParams;
  const range = period(input);
  const pair = typeof input.pair === 'string' ? input.pair : '';
  const [flock, shed] = pair.split('/').map(uuid);
  if (input.pair && (!flock || !shed || pair !== flock + '/' + shed))
    range.valid = false;
  if (pair) range.params.set('pair', pair);
  const response = range.valid
    ? await access.supabase.rpc('lay_report', {
        ...range.args,
        p_flock: (flock ?? null) as string,
        p_shed: (shed ?? null) as string,
      })
    : null;
  const parsed = layReportSchema.safeParse(response?.data);
  const report = parsed.success ? parsed.data : null;
  const admin = access.session.roles.some((r) => r.code === 'admin');
  return (
    <>
      <PageHeader
        title="Lay percentage"
        description="Hen-day production uses eggs attributed to the flock divided by observed live laying hens. The period uses total eggs divided by total hen-days. A rate requires a collection and a positive hen count for every day."
        actions={
          <>
            {report?.entries && flock && shed && (
              <ReportDownload
                path={path}
                filters={{ from: range.from, to: range.to, pair }}
              />
            )}
            <WorkspaceAction href="/reports">Reports</WorkspaceAction>
          </>
        }
      />
      <PeriodFilters range={range} path={path} failed={!report}>
        <FormFieldLabel>
          Flock and shed
          <select
            className={selectStyle}
            required
            name="pair"
            defaultValue={pair}
          >
            <option value="">Choose a placement</option>
            {report?.choices.map((c) => (
              <option key={c.flock + c.shed} value={c.flock + '/' + c.shed}>
                {c.label}
              </option>
            ))}
          </select>
        </FormFieldLabel>
      </PeriodFilters>
      {report && !report.choices.length && (
        <p>No flock placements are available.</p>
      )}
      {report?.entries && flock && shed && (
        <>
          <Metrics
            items={[
              [
                'Period lay rate',
                report.rate === null ? 'Unavailable' : report.rate + '%',
              ],
              ['Missing counts', String(report.missing)],
              ['Zero counts', String(report.zero)],
              ['Missing collections', String(report.noCollection)],
            ]}
          />
          <p className="text-sm text-muted-foreground">
            Days start at flock arrival or the selected start date, whichever is
            later. Shed-only eggs are shown separately and excluded from the
            rate.
          </p>
          <PeriodTable
            page={range.page}
            count={report.count ?? 0}
            path={path + '?' + range.params}
            headers={[
              'Date',
              'Flock eggs',
              'Shed-only eggs',
              'Live laying hens',
              'Lay rate',
              ...(admin ? ['Observation'] : []),
            ]}
          >
            {report.entries.map((row) => (
              <tr key={row.day}>
                <td>
                  <Link
                    href={
                      '/egg-collections?' +
                      new URLSearchParams({ date: row.day, shed })
                    }
                    className="underline"
                  >
                    {row.day}
                  </Link>
                </td>
                <td>{row.eggs ?? 'Missing'}</td>
                <td>{row.unassigned ?? '—'}</td>
                <td>{row.hens ?? 'Missing'}</td>
                <td>{row.rate === null ? '—' : row.rate + '%'}</td>
                {admin && (
                  <td>
                    <CountEditor
                      key={flock + shed + row.revision}
                      flock={flock}
                      shed={shed}
                      date={row.day}
                      hens={row.hens}
                      revision={row.revision}
                    />
                  </td>
                )}
              </tr>
            ))}
          </PeriodTable>
        </>
      )}
    </>
  );
}
