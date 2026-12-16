'use client';
import { Checkbox } from '@/components/ui/checkbox';
import { FormField } from '@/components/admin/form-layout';
import type { AdminRead } from '@/lib/server/admin-read';
import type { RoleList } from '@poultry/validation';
import { useAdminData } from '@/components/admin/use-admin-data';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Badge } from '@/components/ui/badge';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiClientError } from '@poultry/api-client';
import type { Role } from '@poultry/validation';
import { roleApi } from './role-data';
import {
  RoleErrorState,
  RoleForbiddenState,
  RoleLoadingState,
  RolePageHeader,
} from './role-ui';

const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

interface RoleEditorScreenProps {
  result: AdminRead<RoleList>;
  mode: 'create' | 'edit';
  roleId?: string;
  canManage: boolean;
}

export function RoleEditorScreen({
  mode,
  result,
  roleId,
  canManage,
}: RoleEditorScreenProps) {
  const router = useRouter();
  const returnTo =
    mode === 'edit'
      ? `/roles/${encodeURIComponent(roleId ?? '')}/edit`
      : '/roles/new';
  const { data, setData, loading, error, terminalStatus, reload, handleError } =
    useAdminData(result, returnTo);
  const role =
    mode === 'edit'
      ? (data?.roles.find((candidate) => candidate.id === roleId) ?? null)
      : null;

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(
    new Set(),
  );
  const [pending, setPending] = useState<'save' | 'delete' | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [createdRole, setCreatedRole] = useState<Role | null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const roleDraftKey = role
    ? JSON.stringify([
        role.id,
        role.updatedAt,
        role.code,
        role.name,
        role.description,
        role.permissionIds,
      ])
    : null;
  const [loadedRoleDraftKey, setLoadedRoleDraftKey] = useState<string | null>(
    null,
  );

  if (roleDraftKey !== loadedRoleDraftKey) {
    setLoadedRoleDraftKey(roleDraftKey);
    setCode(role?.code ?? '');
    setName(role?.name ?? '');
    setDescription(role?.description ?? '');
    setSelectedPermissions(new Set(role?.permissionIds ?? []));
  }

  function clearMutationFeedback() {
    setMutationError(null);
    setSuccessMessage(null);
  }

  function togglePermission(permissionId: string) {
    clearMutationFeedback();
    setSelectedPermissions((current) => {
      const next = new Set(current);
      if (next.has(permissionId)) next.delete(permissionId);
      else next.add(permissionId);
      return next;
    });
  }

  async function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMutationFeedback();

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (mode === 'create' && !ROLE_CODE_PATTERN.test(code)) {
      setMutationError(
        'Role code must be 2–40 characters of lower snake case: start with a letter and use only lowercase letters, numbers, and underscores.',
      );
      return;
    }
    if (!trimmedName || trimmedName.length > 80) {
      setMutationError(
        'Role name is required and must be no more than 80 characters.',
      );
      return;
    }
    if (trimmedDescription.length > 240) {
      setMutationError('Description must be no more than 240 characters.');
      return;
    }
    if (selectedPermissions.size > 50) {
      setMutationError('Choose no more than 50 permissions.');
      return;
    }
    if (mode === 'edit' && (!role || role.isSystem || !canManage)) return;

    setPending('save');
    const permissionIds =
      data?.permissions
        .filter((permission) => selectedPermissions.has(permission.id))
        .map((permission) => permission.id) ?? [];

    try {
      if (mode === 'create') {
        const created = await roleApi.createRole({
          code,
          name: trimmedName,
          description: trimmedDescription,
          permissionIds,
        });
        setCreatedRole(created);
        setData((current) =>
          current
            ? { ...current, roles: [...current.roles, created] }
            : current,
        );
      } else if (role) {
        const updated = await roleApi.updateRole(role.id, {
          name: trimmedName,
          description: trimmedDescription,
          permissionIds,
        });
        setData((current) =>
          current
            ? {
                ...current,
                roles: current.roles.map((candidate) =>
                  candidate.id === updated.id ? updated : candidate,
                ),
              }
            : current,
        );
        setSuccessMessage('Role changes saved.');
      }
    } catch (caught: unknown) {
      let message = handleError(
        caught,
        mode === 'create'
          ? 'The role could not be created. Try again.'
          : 'The role changes could not be saved. Try again.',
        { source: 'mutation' },
      );
      if (caught instanceof ApiClientError && caught.code === 'CONFLICT') {
        message =
          mode === 'create'
            ? `The server refused this role because its code is already in use. Choose a different code. ${caught.message}`
            : `The server refused these role changes. Reload the role and try again. ${caught.message}`;
      }
      setMutationError(message);
    } finally {
      setPending(null);
    }
  }

  async function confirmDelete() {
    if (!role || role.isSystem || !canManage) return;
    setPending('delete');
    clearMutationFeedback();

    try {
      await roleApi.deleteRole(role.id);
      router.replace('/roles');
      router.refresh();
    } catch (caught: unknown) {
      let message = handleError(
        caught,
        'The role could not be deleted. Try again.',
        { source: 'mutation' },
      );
      if (caught instanceof ApiClientError && caught.code === 'CONFLICT') {
        message = `The server refused deletion because this role is still assigned to one or more users. Reassign those users before trying again. ${caught.message}`;
      }
      setMutationError(message);
      setPending(null);
    }
  }

  const readOnly = mode === 'edit' && role && (role.isSystem || !canManage);
  const showForm =
    mode === 'create'
      ? canManage && !createdRole
      : Boolean(role && canManage && !role.isSystem);

  const title =
    mode === 'create'
      ? 'Create role'
      : role
        ? role.isSystem || !canManage
          ? role.name
          : `Edit ${role.name}`
        : 'Role details';
  const pageDescription =
    mode === 'create'
      ? 'Define a custom role and explicitly choose its permissions.'
      : role?.isSystem
        ? 'Review the protected system role. Its definition and permissions cannot be edited or deleted.'
        : !canManage
          ? 'Review this role and its permission assignments. Management access is required to make changes.'
          : 'Update the role name, description, and permissions, or delete this custom role.';

  return (
    <>
      <RolePageHeader
        title={title}
        description={pageDescription}
        actions={
          <Button asChild variant="outline">
            <Link href="/roles">Back to roles</Link>
          </Button>
        }
      />

      {terminalStatus === 'forbidden' ? <RoleForbiddenState /> : null}
      {terminalStatus === 'redirecting' ? (
        <RoleLoadingState
          title="Your session has expired"
          description="Taking you to sign in before returning to this role."
          redirecting
        />
      ) : null}
      {terminalStatus === null && mode === 'create' && !canManage ? (
        <RoleForbiddenState management />
      ) : null}
      {terminalStatus === null &&
      !(mode === 'create' && !canManage) &&
      loading ? (
        <RoleLoadingState
          title={
            mode === 'create' ? 'Loading permission catalog' : 'Loading role'
          }
          description="Retrieving the latest role and permission records."
        />
      ) : null}
      {terminalStatus === null &&
      !(mode === 'create' && !canManage) &&
      !loading &&
      (error || !data) ? (
        <RoleErrorState
          title={
            mode === 'create'
              ? 'Permission catalog unavailable'
              : 'Role unavailable'
          }
          message={error ?? 'The role data could not be loaded.'}
          onRetry={reload}
        />
      ) : null}

      {terminalStatus === null && !loading && data ? (
        <div className="grid min-w-0 gap-4">
          {mode === 'edit' && !role ? (
            <AdminPanel
              className="border-dashed bg-muted/25 text-sm text-muted-foreground"
              role="alert"
            >
              <h2 className="text-lg font-semibold tracking-tight">
                Role not found
              </h2>
              <p>
                No role with this ID was returned by the server. It may have
                been deleted or the link may be invalid.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"

                  type="button"
                  onClick={reload}
                >
                  Reload roles
                </Button>
                <Link
                  className="font-medium text-primary underline underline-offset-4 hover:text-foreground"
                  href="/roles"
                >
                  Return to roles
                </Link>
              </div>
            </AdminPanel>
          ) : null}

          {createdRole ? (
            <AdminPanel role="status" aria-labelledby="role-created-heading">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
                <div>
                  <h2
                    className="text-lg font-semibold tracking-tight"
                    id="role-created-heading"
                  >
                    Role created
                  </h2>
                  <p>
                    <strong>{createdRole.name}</strong> (
                    <code>{createdRole.code}</code>) was saved with{' '}
                    {createdRole.permissionIds.length}{' '}
                    {createdRole.permissionIds.length === 1
                      ? 'permission'
                      : 'permissions'}
                    .
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild>
                  <Link
                    href={`/roles/${encodeURIComponent(createdRole.id)}/edit`}
                  >
                    Review role
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/roles">Return to roles</Link>
                </Button>
              </div>
            </AdminPanel>
          ) : null}

          {readOnly && role ? (
            <AdminPanel aria-labelledby="readonly-role-heading">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
                <div>
                  <h2
                    className="text-lg font-semibold tracking-tight"
                    id="readonly-role-heading"
                  >
                    Role definition
                  </h2>
                  <p>
                    {role.isSystem
                      ? 'System role · read-only'
                      : 'Read-only access'}
                  </p>
                </div>
                {role.isSystem ? (
                  <Badge variant="outline">System · read-only</Badge>
                ) : null}
              </div>
              <FormFeedback>
                {role.isSystem
                  ? 'The system administrator role is protected by the server and cannot be edited or deleted.'
                  : 'Your account can review this role but cannot change it without the roles.manage permission.'}
              </FormFeedback>
              <dl className="grid min-w-0 gap-4 sm:grid-cols-2 [&_dd]:m-0 [&_dt]:mb-2 [&_dt]:text-sm [&_dt]:font-semibold">
                <div>
                  <dt>Role code</dt>
                  <dd>
                    <code>{role.code}</code>
                  </dd>
                </div>
                <div>
                  <dt>Role name</dt>
                  <dd>{role.name}</dd>
                </div>
                <div>
                  <dt>Description</dt>
                  <dd>{role.description || 'No description provided'}</dd>
                </div>
                <div>
                  <dt>Permissions</dt>
                  <dd>{role.permissionIds.length} assigned</dd>
                </div>
              </dl>
              <section aria-labelledby="readonly-permissions-heading">
                <h3
                  className="text-sm font-semibold"
                  id="readonly-permissions-heading"
                >
                  Assigned permissions
                </h3>
                {role.permissionIds.length ? (
                  <ul className="flex list-none flex-wrap gap-1.5 p-0 [&>li]:rounded-md [&>li]:bg-muted [&>li]:px-2 [&>li]:py-1 [&>li]:text-xs [&>li]:wrap-anywhere">
                    {role.permissionIds.map((permissionId) => {
                      const permission = data.permissions.find(
                        (candidate) => candidate.id === permissionId,
                      );
                      return (
                        <li key={permissionId} title={permission?.description}>
                          {permission
                            ? `${permission.name} (${permission.code})`
                            : `Permission ${permissionId}`}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No permissions assigned.
                  </p>
                )}
              </section>
            </AdminPanel>
          ) : null}

          {showForm ? (
            <AdminPanel aria-labelledby="role-form-heading">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
                <div>
                  <h2
                    className="text-lg font-semibold tracking-tight"
                    id="role-form-heading"
                  >
                    {mode === 'create'
                      ? 'Role definition'
                      : 'Edit role definition'}
                  </h2>
                  <p>
                    Permission changes are not applied until you explicitly save
                    this form.
                  </p>
                </div>
              </div>
              <form
                className="grid min-w-0 gap-4"
                method="post"
                onSubmit={saveRole}
                noValidate
                aria-busy={pending === 'save'}
              >
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <FormField>
                    <Label htmlFor="role-code">Role identifier</Label>
                    <Input
                      id="role-code"
                      name="code"
                      type="text"
                      value={code}
                      onChange={(event) => {
                        clearMutationFeedback();
                        setCode(event.target.value);
                      }}
                      required
                      minLength={2}
                      maxLength={40}
                      pattern="[a-z][a-z0-9_]{1,39}"
                      autoCapitalize="none"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      readOnly={mode === 'edit'}
                      aria-readonly={mode === 'edit'}
                      aria-describedby="role-code-hint"
                      disabled={pending !== null}
                    />
                    <p
                      className="text-sm font-normal text-muted-foreground"
                      id="role-code-hint"
                    >
                      {mode === 'edit'
                        ? 'The role code is immutable.'
                        : 'Suggested from the role name. Use lowercase letters, numbers and underscores.'}
                    </p>
                  </FormField>
                  <FormField>
                    <Label htmlFor="role-name">Role name</Label>
                    <Input
                      id="role-name"
                      name="name"
                      type="text"
                      value={name}
                      onChange={(event) => {
                        clearMutationFeedback();
                        if (
                          mode === 'create' &&
                          (!code || code === roleIdentifier(name))
                        )
                          setCode(roleIdentifier(event.target.value));
                        setName(event.target.value);
                      }}
                      required
                      maxLength={80}
                      autoComplete="off"
                      disabled={pending !== null}
                    />
                  </FormField>
                </div>
                <FormField>
                  <Label htmlFor="role-description">Description</Label>
                  <Textarea
                    className="min-h-24"
                    id="role-description"
                    name="description"
                    value={description}
                    onChange={(event) => {
                      clearMutationFeedback();
                      setDescription(event.target.value);
                    }}
                    rows={4}
                    maxLength={240}
                    disabled={pending !== null}
                    aria-describedby="role-description-hint"
                  />
                  <p
                    className="text-sm font-normal text-muted-foreground"
                    id="role-description-hint"
                  >
                    Optional, up to 240 characters. {description.length}/240
                    entered.
                  </p>
                </FormField>

                <fieldset
                  className="m-0 grid min-w-0 gap-3 rounded-lg border p-3 sm:p-4 [&_legend]:px-1 [&_legend]:text-sm [&_legend]:font-semibold"
                  disabled={pending !== null}
                >
                  <legend>Permissions</legend>
                  <p className="text-sm font-normal text-muted-foreground">
                    Select only the access this role needs. Empty permission
                    sets are allowed.
                  </p>
                  {mode === 'create' && (
                    <div className="grid gap-2 rounded-lg border p-3">
                      <strong>Start with a suggested selection</strong>
                      <p className="text-sm">
                        Choose a starting point, then review each permission.
                        Selecting one replaces the current selection. Website
                        access is separate.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(roleSuggestions).map(
                          ([label, grants]) => (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={pending !== null}
                              key={label}
                              onClick={() => {
                                clearMutationFeedback();
                                setSelectedPermissions(
                                  new Set(
                                    data.permissions
                                      .filter((p) => grants.includes(p.code))
                                      .map((p) => p.id),
                                  ),
                                );
                              }}
                            >
                              {label}
                            </Button>
                          ),
                        )}
                      </div>
                    </div>
                  )}
                  {data.permissions.length ? (
                    <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                      {data.permissions
                        .toSorted((a, b) => a.code.localeCompare(b.code))
                        .map((permission) => (
                          <Label
                            className="flex min-w-0 items-start gap-3 rounded-md border p-3 text-sm"
                            key={permission.id}
                            htmlFor={`permission-${permission.id}`}
                          >
                            <Checkbox
                              className="mt-0.5"
                              id={`permission-${permission.id}`}
                              checked={selectedPermissions.has(permission.id)}
                              onCheckedChange={() =>
                                togglePermission(permission.id)
                              }
                            />
                            <span className="grid min-w-0 gap-1 [&_small]:text-muted-foreground">
                              <strong>{permission.name}</strong>
                              <span className="text-xs capitalize text-muted-foreground">
                                {permission.code
                                  .split('.')
                                  .slice(0, -1)
                                  .join(' ')}
                              </span>
                              <span>
                                {permission.description ||
                                  'No description provided'}
                              </span>
                            </span>
                          </Label>
                        ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      The server returned no permissions to assign.
                    </p>
                  )}
                </fieldset>

                {mutationError ? (
                  <FormFeedback tone="error" role="alert">
                    {mutationError}
                  </FormFeedback>
                ) : null}
                {successMessage ? (
                  <FormFeedback tone="success" role="status">
                    {successMessage}
                  </FormFeedback>
                ) : null}
                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  <Button type="submit" disabled={pending !== null}>
                    {pending === 'save'
                      ? mode === 'create'
                        ? 'Creating…'
                        : 'Saving…'
                      : mode === 'create'
                        ? 'Create role'
                        : 'Save changes'}
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/roles">Cancel</Link>
                  </Button>
                </div>
              </form>
            </AdminPanel>
          ) : null}

          {mode === 'edit' && role && canManage && !role.isSystem ? (
            <AdminPanel
              className="border-destructive/40"
              aria-labelledby="delete-role-heading"
            >
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
                <div>
                  <h2
                    className="text-lg font-semibold tracking-tight"
                    id="delete-role-heading"
                  >
                    Delete role
                  </h2>
                  <p>
                    Deletion is permanent. The server will refuse to delete a
                    role assigned to any user.
                  </p>
                </div>
              </div>
              {!deleteArmed ? (
                <Button
                  variant="destructive"

                  type="button"
                  onClick={() => {
                    clearMutationFeedback();
                    setDeleteArmed(true);
                  }}
                  disabled={pending !== null}
                >
                  Delete role
                </Button>
              ) : (
                <div
                  className="grid gap-3 rounded-md border border-destructive/40 bg-[var(--danger-wash)] p-3 text-sm"
                  role="alert"
                >
                  <p>
                    <strong>Delete {role.name}?</strong> This action cannot be
                    undone. Assigned users must be moved to other roles first.
                  </p>
                  {mutationError ? <p>{mutationError}</p> : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="destructive"

                      type="button"
                      onClick={confirmDelete}
                      disabled={pending !== null}
                    >
                      {pending === 'delete'
                        ? 'Deleting…'
                        : `Permanently delete ${role.name}`}
                    </Button>
                    <Button
                      variant="outline"

                      type="button"
                      onClick={() => setDeleteArmed(false)}
                      disabled={pending !== null}
                    >
                      Keep role
                    </Button>
                  </div>
                </div>
              )}
            </AdminPanel>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function roleIdentifier(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+/, '')
    .slice(0, 40);
}
const roleSuggestions: Record<string, string[]> = {
  'Shed supervisor': [
    'farm.setup.read',
    'flocks.read',
    'eggs.collection.read',
    'eggs.collection.create',
    'flocks.mortality.create',
    'flocks.vaccination.create',
  ],
  'Feed mill': [
    'feed.formulas.read',
    'feed.production.read',
    'feed.production.create',
    'feed.distribution.read',
    'feed.distribution.create',
  ],
  Inventory: [
    'farm.setup.read',
    'purchases.read',
    'eggs.stock.read',
    'trays.read',
  ],
  Accounts: [
    'expenses.read',
    'receivables.read',
    'payments.create',
    'purchases.read',
  ],
};
