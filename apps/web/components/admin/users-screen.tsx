'use client';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { adminApi, type AdminUserList } from './admin-api';
import { AdminTimestamp } from './format';
import { PageHeader } from './page-header';
import { Pagination } from './pagination';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminData } from './use-admin-data';

const PAGE_SIZE = 50;

export function UsersScreen({ canManage }: { canManage: boolean }) {
  const [page, setPage] = useState(1);
  const load = useCallback(
    (signal: AbortSignal) =>
      adminApi.listUsers({ page, perPage: PAGE_SIZE, signal }),
    [page],
  );
  const { data, loading, error, terminalStatus, reload } =
    useAdminData<AdminUserList>(load, '/users');

  return (
    <>
      <PageHeader
        title="Users"
        description="Review Auth identity, profile access, invitations, and assigned roles."
        actions={
          canManage ? (
            <Button asChild><Link  href="/users/invite">
              Invite user
            </Link></Button>
          ) : undefined
        }
      />

      {terminalStatus === 'forbidden' ? (
        <AdminForbiddenState permission="users.read" />
      ) : null}
      {terminalStatus === 'redirecting' ? (
        <AdminLoadingState
          title="Your session has expired"
          description="Taking you to sign in before returning to Users."
          redirecting
        />
      ) : null}
      {terminalStatus === null && loading ? (
        <AdminLoadingState title="Loading users" />
      ) : null}
      {terminalStatus === null && !loading && (error || !data) ? (
        <AdminErrorState
          title="Users unavailable"
          message={error ?? 'The user list could not be loaded.'}
          onRetry={reload}
        />
      ) : null}

      {terminalStatus === null && !loading && data ? (
        <AdminPanel  aria-labelledby="users-list-heading">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <div>
              <h2 className="text-lg font-semibold tracking-tight" id="users-list-heading">User directory</h2>
              <p>
                Accounts are ordered by email and ID, exactly as returned by the
                server.
              </p>
            </div>
          </div>

          {data.users.length === 0 ? (
            <EmptyRecords  role="status">
              <h3 className="text-sm font-semibold">No users found</h3>
              <p>
                There are no accounts on this page. Return to the first page or
                invite a user if you have management access.
              </p>
              {page > 1 ? (
                <Button variant="outline"
                  
                  type="button"
                  onClick={() => setPage(1)}
                >
                  Return to first page
                </Button>
              ) : null}
            </EmptyRecords>
          ) : (
            <>
              <div className="min-w-0 overflow-hidden rounded-lg border">
                <Table className="bg-card [&_thead]:bg-muted/50 min-w-full [&_td]:max-w-72">
                  <TableCaption className="sr-only">
                    Administrative users, page {data.page}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">User</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Profile</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Invitation and confirmation</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Last sign-in</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Roles</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.users.map((user) => (
                      <TableRow key={user.id}>
                        <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">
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
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          <Badge
                            variant={user.isActive ? 'secondary' : 'outline'}
                          >
                            {user.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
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
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          {user.lastSignInAt ? (
                            <AdminTimestamp value={user.lastSignInAt} />
                          ) : (
                            'Never'
                          )}
                        </TableCell>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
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
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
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
                </Table>
              </div>
              <Pagination
                label="User pages"
                page={data.page}
                perPage={data.perPage}
                total={data.total}
                busy={loading}
                onPageChange={setPage}
              />
            </>
          )}
        </AdminPanel>
      ) : null}
    </>
  );
}
