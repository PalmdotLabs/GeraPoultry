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
        can('farm.setup.read') && { href: '/farm-setup/sheds', label: 'Sheds' },
        can('farm.setup.read') && {
          href: '/farm-setup/breeds',
          label: 'Breeds',
        },
        can('farm.setup.read') &&
          (can('eggs.collection.read') || can('eggs.collection.create')) && {
            href: '/farm-setup/egg-grades',
            label: 'Egg grades',
          },
        isAdmin && {
          href: '/farm-setup/cold-storage-locations',
          label: 'Cold storage locations',
        },
        isAdmin && { href: '/settings/ingredients', label: 'Ingredients' },
        isAdmin && { href: '/settings/medicines', label: 'Medicines' },
        isAdmin && {
          href: '/settings/vaccinations',
          label: 'Vaccines and reminders',
        },
        isAdmin && {
          href: '/settings#egg-stock-rules',
          label: 'Egg stock rules',
        },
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
      title: 'Administration',
      icon: ShieldCheck,
      tone: 'blue',
      links: [
        !isAdmin && can('users.read') && { href: '/users', label: 'Users' },
        !isAdmin && can('roles.read') && { href: '/roles', label: 'Roles' },
        !isAdmin &&
          can('audit.read') && {
            href: '/audit-events',
            label: 'Audit history',
          },
      ],
    },
  ];
  return (
    <>
      <PageHeader
        title="Settings"
        description={
          isAdmin
            ? 'Manage reference lists and workspace rules.'
            : 'Open the administration areas available to your account.'
        }
      />
      <div className="grid items-start gap-4 max-w-4xl md:grid-cols-2">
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
