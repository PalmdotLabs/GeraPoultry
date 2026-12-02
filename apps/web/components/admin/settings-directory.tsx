import type { AuthenticatedSession } from '@/lib/server/session-context';
import { PageHeader } from './page-header';
import { AdminPanel } from './admin-panel';
import { WorkspaceAction } from './workspace-actions';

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
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map(
          ({ title, links }) =>
            links.some(Boolean) && (
              <AdminPanel key={title}>
                <h2 className="text-lg font-semibold">{title}</h2>
                <div className="flex flex-wrap gap-2">
                  {links.map(
                    (item) =>
                      item && (
                        <WorkspaceAction key={item.href} href={item.href}>
                          {item.label}
                        </WorkspaceAction>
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
