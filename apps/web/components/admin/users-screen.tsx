import { AdminTable } from '@/components/admin/admin-table';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

import Link from 'next/link';
import type { AdminUserList } from './admin-api';
import { AdminTimestamp } from './format';
import { PageHeader } from './page-header';
import { FarmListPagination, FarmListRetry } from './farm-list-controls';
import type { AdminRead } from '@/lib/server/admin-read';
import { AdminForbiddenState } from './admin-states';

export function UsersScreen({
  result,
  page,
  canManage,
}: {
  result: AdminRead<AdminUserList>;
  page: number;
  canManage: boolean;
}) {
  const { data, error, forbidden } = result;

  return (
    <>
      <PageHeader
        title="Users"
        description="Review user access, invitations, and assigned roles."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/users/invite">Invite user</Link>
            </Button>
          ) : undefined
        }
      />

      {forbidden ? (
        <AdminForbiddenState permission="users.read" />
      ) : !data ? (
        <FarmListRetry title="Could not load users" message={error} />
      ) : (
        <AdminPanel aria-labelledby="users-list-heading">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <div>
              <h2
                className="text-lg font-semibold tracking-tight"
                id="users-list-heading"
              >
                User directory
              </h2>
              <p>
                Accounts are ordered by email and ID, exactly as returned by the
                server.
              </p>
            </div>
          </div>

          {data.users.length === 0 ? (
            <EmptyRecords role="status">
              <h3 className="text-sm font-semibold">No users found</h3>
              <p>
                There are no accounts on this page. Return to the first page or
                invite a user if you have management access.
              </p>
              {page > 1 ? (
                <Button asChild variant="outline">
                  <Link href="/users">Return to first page</Link>
                </Button>
              ) : null}
            </EmptyRecords>
          ) : (
            <>
              <div className="min-w-0 overflow-hidden rounded-lg border">
                <AdminTable>
                  <TableCaption className="sr-only">
                    Administrative users, page {data.page}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">User</TableHead>
                      <TableHead scope="col">Profile</TableHead>
                      <TableHead scope="col">
                        Invitation and confirmation
                      </TableHead>
                      <TableHead scope="col">Last sign-in</TableHead>
                      <TableHead scope="col">Roles</TableHead>
                      <TableHead scope="col">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.users.map((user) => (
                      <TableRow key={user.id}>
                        <TableHead scope="row">
                          <Link
                            className="font-semibold text-primary underline-offset-4 hover:underline"
                            href={`/users/${user.id}`}
                          >
                            {user.displayName}
                          </Link>
                          <span className="text-sm text-muted-foreground">
                            {user.email ?? 'No email recorded'}
                          </span>
                        </TableHead>
                        <TableCell>
                          <Badge
                            variant={user.isActive ? 'secondary' : 'outline'}
                          >
                            {!user.isActive
                              ? 'Inactive'
                              : user.invitedAt && !user.emailConfirmedAt
                                ? 'Invitation pending'
                                : !user.roles.length
                                  ? 'No access · assign a role'
                                  : 'Active'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ul className="grid list-none gap-1 p-0 text-sm">
                            <li>
                              {user.invitedAt ? (
                                <>
                                  Invited{' '}
                                  <AdminTimestamp value={user.invitedAt} />
                                </>
                              ) : (
                                'No invitation recorded'
                              )}
                            </li>
                            <li>
                              {user.emailConfirmedAt ? (
                                <>
                                  Email confirmed{' '}
                                  <AdminTimestamp
                                    value={user.emailConfirmedAt}
                                  />
                                </>
                              ) : user.invitedAt ? (
                                'Invitation awaiting confirmation'
                              ) : (
                                'Email not confirmed'
                              )}
                            </li>
                          </ul>
                        </TableCell>
                        <TableCell>
                          {user.lastSignInAt ? (
                            <AdminTimestamp value={user.lastSignInAt} />
                          ) : (
                            'Never'
                          )}
                        </TableCell>
                        <TableCell>
                          {user.roles.length ? (
                            <ul
                              className="flex list-none flex-wrap gap-2 p-0 [&>li]:flex [&>li]:min-w-0 [&>li]:flex-wrap [&>li]:items-center [&>li]:gap-1.5 [&>li]:rounded-md [&>li]:bg-muted [&>li]:px-2 [&>li]:py-1 [&>li>code]:text-xs [&>li>code]:text-muted-foreground grid list-none gap-1 p-0 text-sm"
                              aria-label={`Roles assigned to ${user.displayName}`}
                            >
                              {user.roles.map((role) => (
                                <li key={role.id}>
                                  <span>{role.name}</span>
                                  <code>{role.code}</code>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              No roles assigned
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Link
                            className="font-medium text-primary underline underline-offset-4 hover:text-foreground"
                            href={`/users/${user.id}`}
                            aria-label={`View ${user.displayName}`}
                          >
                            View
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </AdminTable>
              </div>
              <FarmListPagination
                path="/users"
                label="User pages"
                page={data.page}
                perPage={data.perPage}
                total={data.total}
              />
            </>
          )}
        </AdminPanel>
      )}
    </>
  );
}
