import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import { reportLinks } from '@/lib/report-links';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Reports' };

export default async function ReportsPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Freports');
  const header = (
    <PageHeader
      title="Reports"
      description="Open spending, production, stock, sales and receivables reports."
    />
  );
  if (access.status !== 'authenticated')
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );

  const { permissions } = access.session;
  const available = reportLinks.filter(
    (link) =>
      link.any.some((code) => permissions.includes(code)) &&
      (link.also?.every((code) => permissions.includes(code)) ?? true),
  );
  return (
    <>
      {header}
      {available.length ? (
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
          {available.map((link) => (
            <AdminPanel key={link.href} >
              <h2 className="text-lg font-semibold tracking-tight">
                <Link className="font-medium text-primary underline underline-offset-4 hover:text-foreground" href={link.href}>
                  {link.title}
                </Link>
              </h2>
              <p>{link.description}</p>
            </AdminPanel>
          ))}
        </div>
      ) : (
        <AdminForbiddenState />
      )}
    </>
  );
}
