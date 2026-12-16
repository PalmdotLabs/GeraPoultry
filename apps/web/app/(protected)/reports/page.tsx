import { ArrowUpRight, Egg, Factory, Sprout, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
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
      actions={
        access.status === 'authenticated' &&
        access.session.roles.some((role) => role.code === 'admin') ? (
          <WorkspaceAction href="/corrections">
            Corrections and reversals
          </WorkspaceAction>
        ) : null
      }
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
  const groups = [
    {
      title: 'Farm and flock',
      prefixes: ['/reports/lay', '/flocks', '/reports/flock-mortality'],
      icon: Sprout,
    },
    {
      title: 'Eggs and trays',
      prefixes: [
        '/reports/trays',
        '/egg-',
        '/reports/egg-production',
        '/tray-ledger',
      ],
      icon: Egg,
      tone: 'gold',
    },
    {
      title: 'Feed mill',
      prefixes: ['/ingredient-stock', '/feed-', '/reports/feed-stock'],
      icon: Factory,
      tone: 'clay',
    },
    {
      title: 'Finance',
      prefixes: ['/reports/sales', '/reports/spending', '/receivables'],
      icon: Wallet,
      tone: 'blue',
    },
  ];
  return (
    <>
      {header}
      {available.length ? (
        <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
          {groups.map(({ title, prefixes, icon: Icon, tone }) => {
            const links = available.filter(({ href }) =>
              prefixes.some((prefix) => href.startsWith(prefix)),
            );
            if (!links.length) return null;
            return (
              <section
                key={title}
                data-tone={tone}
                className="overflow-hidden rounded-2xl border bg-card"
              >
                <h2 className="flex items-center gap-3 border-b p-4 text-base font-semibold">
                  <span className="area-icon size-9">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {title}
                </h2>
                <ul className="divide-y">
                  {links.map(({ href, title, description }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/45"
                      >
                        <span className="grid gap-1">
                          <span className="text-sm font-semibold group-hover:underline">
                            {title}
                          </span>
                          <span className="text-sm text-muted-foreground">
                            {description}
                          </span>
                        </span>
                        <ArrowUpRight
                          className="size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <AdminForbiddenState />
      )}
    </>
  );
}
