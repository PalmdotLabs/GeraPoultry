import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { ReportDateForm } from '@/components/admin/report-date-form';
import { resolveReportDate } from '@/lib/server/report-date';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Daily egg production' };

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
        <Button asChild variant="outline"><Link  href="/egg-collections">
          Egg collection
        </Link></Button>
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
      <AdminPanel >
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
            <div className="min-w-0 overflow-hidden rounded-lg border">
              <Table className="bg-card [&_thead]:bg-muted/50 min-w-full [&_td]:max-w-72">
                <TableCaption className="sr-only">
                  Egg production by shed and grade
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    {[
                      'Shed',
                      'Grade',
                      'Good',
                      'Cracked or broken',
                      'Dirty or stained',
                      'Total',
                    ].map((label) => (
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col" key={label}>
                        {label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.data.map((row) => (
                    <TableRow key={`${row.shed_id}-${row.grade_id}`}>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.shed_name}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.grade_name}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.good_egg_count}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.cracked_egg_count}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.dirty_egg_count}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.total_egg_count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ))}
      </AdminPanel>
    </>
  );
}
