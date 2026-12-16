import { AdminPanel } from '@/components/admin/admin-panel';
import { Badge } from '@/components/ui/badge';
import type { Session } from '@poultry/validation';

export function SessionAccount({ session }: { session: Session }) {
  return (
    <div className="grid min-w-0 gap-4">
      <AdminPanel aria-labelledby="identity-heading">
        <div className="flex min-w-0 flex-wrap items-start gap-3 [&_p]:wrap-anywhere [&_p]:text-sm [&_p]:text-muted-foreground">
          <div
            className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-lg font-semibold text-primary"
            aria-hidden="true"
          >
            {session.user.displayName.trim().charAt(0).toUpperCase()}
          </div>
          <div>
            <h2
              className="text-lg font-semibold tracking-tight"
              id="identity-heading"
            >
              {session.user.displayName}
            </h2>
            <p>
              {session.user.email ??
                'No email address is associated with this account.'}
            </p>
          </div>
          <Badge variant="secondary">Active</Badge>
        </div>
        <dl className="grid min-w-0 gap-4 sm:grid-cols-2 [&_dd]:m-0 [&_dt]:mb-2 [&_dt]:text-sm [&_dt]:font-semibold">
          <div>
            <dt>Roles</dt>
            <dd>
              {session.roles.length ? (
                <ul
                  className="flex list-none flex-wrap gap-2 p-0 [&>li]:flex [&>li]:min-w-0 [&>li]:flex-wrap [&>li]:items-center [&>li]:gap-1.5 [&>li]:rounded-md [&>li]:bg-muted [&>li]:px-2 [&>li]:py-1 [&>li>code]:text-xs [&>li>code]:text-muted-foreground"
                  aria-label="Assigned roles"
                >
                  {session.roles.map((role) => (
                    <li key={role.code}>
                      <span>{role.name}</span>
                      <code>{role.code}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                'No roles are assigned.'
              )}
            </dd>
          </div>
          <div>
            <dt>Permissions</dt>
            <dd>
              {session.permissions.length ? (
                <ul
                  className="flex list-none flex-wrap gap-1.5 p-0 [&>li]:rounded-md [&>li]:bg-muted [&>li]:px-2 [&>li]:py-1 [&>li]:text-xs [&>li]:wrap-anywhere"
                  aria-label="Effective permissions"
                >
                  {session.permissions.map((permission) => (
                    <li
                      className="capitalize"
                      key={permission}
                      title={permission}
                    >
                      {permission.replaceAll('.', ' · ').replaceAll('_', ' ')}
                    </li>
                  ))}
                </ul>
              ) : (
                'No effective permissions.'
              )}
            </dd>
          </div>
        </dl>
      </AdminPanel>
    </div>
  );
}
