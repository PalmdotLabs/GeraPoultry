import Link from 'next/link';
import { ArrowRight, ClipboardList, ShieldCheck, Sprout } from 'lucide-react';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { PageHeader } from './page-header';
import { AdminPanel } from './admin-panel';

export function SettingsDirectory({
  session,
}: {
  session: AuthenticatedSession['session'];
}) {
  const can = (permission: string) => session.permissions.includes(permission);
  const isAdmin = session.roles.some(({ code }) => code === 'admin');
  const groups = [
    {
      title: 'Farm and stock',
      icon: Sprout,
      tone: undefined,
      links: [
        can('farm.setup.read') && { href: '/farm-setup', label: 'Farm setup' },
        isAdmin && { href: '/settings/ingredients', label: 'Ingredients' },
        isAdmin && { href: '/settings/medicines', label: 'Medicines' },
        isAdmin && {
          href: '/settings/vaccinations',
          label: 'Vaccines and reminders',
        },
        isAdmin && { href: '/settings/egg-stock', label: 'Egg stock rules' },
      ],
    },
    {
      title: 'Business records',
      icon: ClipboardList,
      tone: 'gold',
      links: [
        isAdmin && { href: '/settings/suppliers', label: 'Suppliers' },
        isAdmin && { href: '/settings/customers', label: 'Customers' },
        isAdmin && {
          href: '/settings/expense-categories',
          label: 'Expense categories',
        },
      ],
    },
    {
      title: 'Access and activity',
      icon: ShieldCheck,
      tone: 'blue',
      links: [
        can('users.read') && { href: '/users', label: 'Users' },
        can('roles.read') && { href: '/roles', label: 'Roles' },
        can('audit.read') && { href: '/audit-events', label: 'Audit history' },
      ],
    },
  ];
  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage reference lists, workspace rules, and access."
      />
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map(
          ({ title, links, icon: Icon, tone }) =>
            links.some(Boolean) && (
              <AdminPanel key={title} data-tone={tone}>
                <div className="flex items-center gap-3">
                  <span className="area-icon size-9">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-base font-semibold">{title}</h2>
                </div>
                <div className="grid divide-y border-t">
                  {links.map(
                    (item) =>
                      item && (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="flex items-center justify-between gap-2 py-3 text-sm font-medium hover:text-primary hover:underline"
                        >
                          {item.label}
                          <ArrowRight
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                        </Link>
                      ),
                  )}
                </div>
              </AdminPanel>
            ),
        )}
      </div>
    </>
  );
}
