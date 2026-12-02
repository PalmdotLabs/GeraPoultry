'use client';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

import Link from 'next/link';
import { useMemo } from 'react';
import { useRoleData } from './role-data';
import { getRoleDirectoryAction } from './role-navigation';
import {
  RoleErrorState,
  RoleForbiddenState,
  RoleLoadingState,
  RolePageHeader,
} from './role-ui';

export function RolesScreen({ canManage }: { canManage: boolean }) {
  const { data, loading, error, terminalStatus, reload } =
    useRoleData('/roles');

  const permissionById = useMemo(
    () =>
      new Map(
        data?.permissions.map((permission) => [permission.id, permission]),
      ),
    [data],
  );

  return (
    <>
      <RolePageHeader
        title="Roles"
        description="Review role definitions and their assigned permissions."
        actions={
          canManage ? (
            <Button asChild><Link  href="/roles/new">
              Create role
            </Link></Button>
          ) : undefined
        }
      />

      {terminalStatus === 'forbidden' ? <RoleForbiddenState /> : null}
      {terminalStatus === 'redirecting' ? (
        <RoleLoadingState
          title="Your session has expired"
          description="Taking you to sign in before returning to Roles."
          redirecting
        />
      ) : null}
      {terminalStatus === null && loading ? <RoleLoadingState /> : null}
      {terminalStatus === null && !loading && (error || !data) ? (
        <RoleErrorState
          title="Roles unavailable"
          message={error ?? 'The role list could not be loaded.'}
          onRetry={reload}
        />
      ) : null}

      {terminalStatus === null && !loading && data ? (
        <div className="grid min-w-0 gap-4">
          <AdminPanel  aria-labelledby="role-list-heading">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
              <div>
                <h2 className="text-lg font-semibold tracking-tight" id="role-list-heading">Role directory</h2>
                <p>
                  {data.roles.length}{' '}
                  {data.roles.length === 1 ? 'role' : 'roles'} returned by the
                  server. System roles are always read-only.
                </p>
              </div>
            </div>

            {data.roles.length === 0 ? (
              <EmptyRecords  role="status">
                <h3 className="text-sm font-semibold">No roles found</h3>
                <p>
                  No roles have been recorded.{' '}
                  {canManage
                    ? 'Create a custom role to begin.'
                    : 'Contact an administrator if you expected to see a role.'}
                </p>
                {canManage ? (
                  <Button asChild><Link  href="/roles/new">
                    Create role
                  </Link></Button>
                ) : null}
              </EmptyRecords>
            ) : (
              <div className="min-w-0 overflow-hidden rounded-lg border">
                <Table className="bg-card [&_thead]:bg-muted/50 min-w-full [&_td]:max-w-72">
                  <TableCaption className="sr-only">Custom and system roles</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Role</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Description</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Permissions</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.roles.map((role) => {
                      const action = getRoleDirectoryAction(role, canManage);
                      return (
                        <TableRow key={role.id}>
                          <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">
                            {role.name}
                            <span className="text-sm text-muted-foreground">
                              <code>{role.code}</code>
                            </span>
                            {role.isSystem ? (
                              <Badge variant="outline" >
                                System · read-only
                              </Badge>
                            ) : null}
                          </TableHead>
                          <TableCell className="px-3 whitespace-normal wrap-anywhere">
                            {role.description || (
                              <span className="text-sm text-muted-foreground">
                                No description provided
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="px-3 whitespace-normal wrap-anywhere">
                            {role.permissionIds.length ? (
                              <ul
                                className="flex list-none flex-wrap gap-1.5 p-0 [&>li]:rounded-md [&>li]:bg-muted [&>li]:px-2 [&>li]:py-1 [&>li]:text-xs [&>li]:wrap-anywhere"
                                aria-label={`Permissions assigned to ${role.name}`}
                              >
                                {role.permissionIds.map((permissionId) => {
                                  const permission =
                                    permissionById.get(permissionId);
                                  return (
                                    <li
                                      key={permissionId}
                                      title={permission?.description}
                                    >
                                      {permission?.name ??
                                        'Permission details unavailable'}
                                    </li>
                                  );
                                })}
                              </ul>
                            ) : (
                              <span className="text-sm text-muted-foreground">
                                No permissions assigned
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="px-3 whitespace-normal wrap-anywhere">
                            <Link
                              className="font-medium text-primary underline underline-offset-4 hover:text-foreground"
                              href={action.href}
                              aria-label={action.ariaLabel}
                            >
                              {action.label}
                            </Link>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </AdminPanel>

          <AdminPanel
            
            aria-labelledby="permission-catalog-heading"
          >
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
              <div>
                <h2 className="text-lg font-semibold tracking-tight" id="permission-catalog-heading">Permission catalog</h2>
                <p>
                  Read-only permission definitions available for custom role
                  assignments.
                </p>
              </div>
            </div>
            {data.permissions.length === 0 ? (
              <EmptyRecords  role="status">
                <h3 className="text-sm font-semibold">No permissions available</h3>
                <p>The server returned an empty permission catalog.</p>
              </EmptyRecords>
            ) : (
              <div className="min-w-0 overflow-hidden rounded-lg border">
                <Table className="bg-card [&_thead]:bg-muted/50 min-w-full [&_td]:max-w-72">
                  <TableCaption className="sr-only">
                    Available role permissions
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Permission</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Code</TableHead>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Description</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.permissions.map((permission) => (
                      <TableRow key={permission.id}>
                        <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">{permission.name}</TableHead>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          <code>{permission.code}</code>
                        </TableCell>
                        <TableCell className="px-3 whitespace-normal wrap-anywhere">
                          {permission.description || (
                            <span className="text-sm text-muted-foreground">
                              No description provided
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </AdminPanel>
        </div>
      ) : null}
    </>
  );
}
