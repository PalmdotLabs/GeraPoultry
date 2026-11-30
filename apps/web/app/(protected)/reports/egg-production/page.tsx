import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { ReportDateForm } from '@/components/admin/report-date-form';
import { resolveReportDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Daily egg production | Fieldbook' };

export default async function DailyEggProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string | string[] }>;
}) {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Freports%2Fegg-production');
  const header = (
    <PageHeader
      title="Daily egg production"
      description="Review production by shed, grade and egg quality."
      actions={
        <Link className="button button-secondary" href="/egg-collections">
          Egg collection
        </Link>
      }
    />
  );
  if (
    access.status === 'forbidden' ||
    !access.session.permissions.includes('eggs.collection.read') ||
    !access.session.permissions.includes('farm.setup.read')
  ) {
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  }
  const date = resolveReportDate((await searchParams).date);
  const result = date.success
    ? await access.supabase.rpc('get_daily_egg_production', {
        p_collection_date: date.data,
      })
    : null;
  return (
    <>
      {header}
      <section className="admin-panel admin-form-panel">
        <ReportDateForm date={date.success ? date.data : undefined} />
        {!date.success && <p role="alert">Choose a valid report date.</p>}
        {result?.error && (
          <p role="alert">
            Could not load daily production. Reload to try again.
          </p>
        )}
        {result?.data &&
          (result.data.length === 0 ? (
            <p>No egg collection was recorded on this date.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption className="sr-only">
                  Egg production by shed and grade
                </caption>
                <thead>
                  <tr>
                    {[
                      'Shed',
                      'Grade',
                      'Good',
                      'Cracked or broken',
                      'Dirty or stained',
                      'Total',
                    ].map((label) => (
                      <th scope="col" key={label}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((row) => (
                    <tr key={`${row.shed_id}-${row.grade_id}`}>
                      <td>{row.shed_name}</td>
                      <td>{row.grade_name}</td>
                      <td>{row.good_egg_count}</td>
                      <td>{row.cracked_egg_count}</td>
                      <td>{row.dirty_egg_count}</td>
                      <td>{row.total_egg_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </section>
    </>
  );
}
