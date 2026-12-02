'use client';
import { Checkbox } from '@/components/ui/checkbox';
import type { AdminRead } from '@/lib/server/admin-read';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Badge } from '@/components/ui/badge';
import { EmptyRecords } from '@/components/admin/empty-records';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ApiClientError } from '@poultry/api-client';
import { adminApi, type AdminRoleCatalog, type AdminUser } from './admin-api';
import { AdminTimestamp } from './format';
import { PageHeader } from './page-header';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminData } from './use-admin-data';

export interface UserDetailData {
  user: AdminUser;
  catalog: AdminRoleCatalog | null;
}

interface UserDetailScreenProps {
  result: AdminRead<UserDetailData>;
  userId: string;
  canManageUsers: boolean;
  canReadRoles: boolean;
}

function MutationMessage({
  error,
  conflict,
  success,
  onReload,
}: {
  error: string | null;
  conflict: boolean;
  success: string | null;
  onReload: () => void;
}) {
  return (
    <>
      {error ? (
        <FormFeedback tone="error" role="alert">
          <p>{error}</p>
          {conflict ? (
            <>
              <p>
                The server rejected the change. Reload the current state before
                trying again; final-admin and other integrity safeguards remain
                authoritative.
              </p>
              <Button
                variant="link"
                className="justify-self-start px-0"
                type="button"
                onClick={onReload}
              >
                Reload current user
              </Button>
            </>
          ) : null}
        </FormFeedback>
      ) : null}
      {success ? (
        <FormFeedback tone="success" role="status">
          {success}
        </FormFeedback>
      ) : null}
    </>
  );
}

export function UserDetailScreen({
  result,
  userId,
  canManageUsers,
  canReadRoles,
}: UserDetailScreenProps) {
  const includeCatalog = canManageUsers && canReadRoles;
  const { data, setData, loading, error, terminalStatus, reload, handleError } =
    useAdminData(result, `/users/${userId}`);

  const [active, setActive] = useState(false);
  const [activeDirty, setActiveDirty] = useState(false);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [rolesDirty, setRolesDirty] = useState(false);
  const [pending, setPending] = useState<'active' | 'roles' | null>(null);
  const [confirmingDeactivation, setConfirmingDeactivation] = useState(false);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [activeConflict, setActiveConflict] = useState(false);
  const [activeSuccess, setActiveSuccess] = useState<string | null>(null);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [rolesConflict, setRolesConflict] = useState(false);
  const [rolesSuccess, setRolesSuccess] = useState<string | null>(null);
  const [loadedDraftData, setLoadedDraftData] = useState<UserDetailData | null>(
    null,
  );

  if (data !== loadedDraftData) {
    const isDifferentUser = data?.user.id !== loadedDraftData?.user.id;
    setLoadedDraftData(data);
    if (data && (isDifferentUser || !activeDirty)) {
      setActive(data.user.isActive);
    }
    if (data && (isDifferentUser || !rolesDirty)) {
      setSelectedRoleIds(data.user.roles.map((role) => role.id));
    }
  }

  function reloadDetails() {
    setActiveDirty(false);
    setRolesDirty(false);
    setConfirmingDeactivation(false);
    setActiveError(null);
    setActiveConflict(false);
    setActiveSuccess(null);
    setRolesError(null);
    setRolesConflict(false);
    setRolesSuccess(null);
    reload();
  }

  async function saveActive() {
    if (!data || pending || !activeDirty) return;

    setPending('active');
    setActiveError(null);
    setActiveConflict(false);
    setActiveSuccess(null);
    try {
      const user = await adminApi.setUserActive(data.user.id, {
        isActive: active,
      });
      setData((current) => (current ? { ...current, user } : current));
      setActiveDirty(false);
      setConfirmingDeactivation(false);
      setActiveSuccess(
        user.isActive
          ? 'The user profile is active.'
          : 'The user profile is inactive. Their assigned roles were not changed.',
      );
    } catch (caught) {
      setActiveConflict(
        caught instanceof ApiClientError && caught.status === 409,
      );
      setActiveError(
        handleError(
          caught,
          'The active status could not be saved. Try again.',
          { source: 'mutation' },
        ),
      );
    } finally {
      setPending(null);
    }
  }

  function submitActive(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active) {
      setConfirmingDeactivation(true);
      return;
    }
    void saveActive();
  }

  async function saveRoles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || pending || !rolesDirty || !includeCatalog) return;

    setPending('roles');
    setRolesError(null);
    setRolesConflict(false);
    setRolesSuccess(null);
    try {
      const user = await adminApi.setUserRoles(data.user.id, {
        roleIds: selectedRoleIds,
      });
      setData((current) => (current ? { ...current, user } : current));
      setRolesDirty(false);
      setRolesSuccess(
        user.roles.length
          ? 'The assigned roles were saved.'
          : 'All role assignments were removed.',
      );
    } catch (caught) {
      setRolesConflict(
        caught instanceof ApiClientError && caught.status === 409,
      );
      setRolesError(
        handleError(
          caught,
          'The role assignments could not be saved. Try again.',
          { source: 'mutation' },
        ),
      );
    } finally {
      setPending(null);
    }
  }

  const canEditRoles = includeCatalog && Boolean(data?.catalog);

  return (
    <>
      <PageHeader
        title={data?.user.displayName ?? 'User details'}
        description="Inspect Auth and profile state, then save activation and role assignments independently."
        actions={
          <Button asChild variant="outline">
            <Link href="/users">Back to users</Link>
          </Button>
        }
      />

      {terminalStatus === 'forbidden' ? (
        <AdminForbiddenState permission="users.read" />
      ) : null}
      {terminalStatus === 'redirecting' ? (
        <AdminLoadingState
          title="Your session has expired"
          description="Taking you to sign in before returning to this user."
          redirecting
        />
      ) : null}
      {terminalStatus === null && loading ? (
        <AdminLoadingState title="Loading user details" />
      ) : null}
      {terminalStatus === null && !loading && (error || !data) ? (
        <AdminErrorState
          title="User details unavailable"
          message={error ?? 'The current user record could not be loaded.'}
          onRetry={reloadDetails}
        />
      ) : null}

      {terminalStatus === null && !loading && data ? (
        <div className="grid min-w-0 gap-4">
          <AdminPanel aria-labelledby="user-identity-heading">
            <div className="flex min-w-0 flex-wrap items-start gap-3 [&_p]:wrap-anywhere [&_p]:text-sm [&_p]:text-muted-foreground">
              <div
                className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-lg font-semibold text-primary"
                aria-hidden="true"
              >
                {data.user.displayName.trim().charAt(0).toUpperCase()}
              </div>
              <div>
                <h2
                  className="text-lg font-semibold tracking-tight"
                  id="user-identity-heading"
                >
                  {data.user.displayName}
                </h2>
                <p>{data.user.email ?? 'No email recorded'}</p>
              </div>
              <Badge variant={data.user.isActive ? 'secondary' : 'outline'}>
                {data.user.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <dl className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 [&_dd]:m-0 [&_dd]:wrap-anywhere [&_dd]:font-medium [&_dt]:text-sm [&_dt]:text-muted-foreground [&>div]:min-w-0 [&>div]:rounded-md [&>div]:bg-muted/45 [&>div]:p-3">
              <div>
                <dt>User ID</dt>
                <dd>
                  <code>{data.user.id}</code>
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>
                  <AdminTimestamp value={data.user.createdAt} />
                </dd>
              </div>
              <div>
                <dt>Invited</dt>
                <dd>
                  {data.user.invitedAt ? (
                    <AdminTimestamp value={data.user.invitedAt} />
                  ) : (
                    'Not recorded'
                  )}
                </dd>
              </div>
              <div>
                <dt>Email confirmed</dt>
                <dd>
                  {data.user.emailConfirmedAt ? (
                    <AdminTimestamp value={data.user.emailConfirmedAt} />
                  ) : (
                    'Not confirmed'
                  )}
                </dd>
              </div>
              <div>
                <dt>Last sign-in</dt>
                <dd>
                  {data.user.lastSignInAt ? (
                    <AdminTimestamp value={data.user.lastSignInAt} />
                  ) : (
                    'Never'
                  )}
                </dd>
              </div>
            </dl>
          </AdminPanel>

          <AdminPanel aria-labelledby="profile-status-heading">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
              <div>
                <h2
                  className="text-lg font-semibold tracking-tight"
                  id="profile-status-heading"
                >
                  Profile activation
                </h2>
                <p>
                  Activation is separate from role assignment. Inactive users
                  can be reactivated.
                </p>
              </div>
            </div>
            {canManageUsers ? (
              <form
                className="grid min-w-0 gap-4"
                method="post"
                onSubmit={submitActive}
              >
                <label className="flex min-w-0 items-start gap-3 rounded-md border p-3 text-sm [&_small]:block [&_small]:text-muted-foreground">
                  <Checkbox
                    className="mt-0.5"
                    checked={active}
                    disabled={pending !== null || confirmingDeactivation}
                    onCheckedChange={(checked) => {
                      setActive(checked === true);
                      setActiveDirty(true);
                      setActiveError(null);
                      setActiveSuccess(null);
                    }}
                  />
                  <span>
                    <strong>Active profile</strong>
                    <small>
                      Allow this identity to use its assigned access.
                    </small>
                  </span>
                </label>
                <MutationMessage
                  error={activeError}
                  conflict={activeConflict}
                  success={activeSuccess}
                  onReload={reloadDetails}
                />
                {confirmingDeactivation ? (
                  <div
                    className="grid gap-3 rounded-lg border border-destructive/40 bg-[var(--danger-wash)] p-4"
                    role="alert"
                  >
                    <h3 className="text-sm font-semibold">
                      Deactivate this user?
                    </h3>
                    <p>
                      This changes profile access only; it does not delete Auth
                      data or role assignments. The server may refuse a
                      final-admin change.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                      <Button
                        variant="destructive"

                        type="button"
                        disabled={pending !== null}
                        onClick={() => void saveActive()}
                      >
                        {pending === 'active'
                          ? 'Deactivating…'
                          : 'Confirm deactivation'}
                      </Button>
                      <Button
                        variant="outline"

                        type="button"
                        disabled={pending !== null}
                        onClick={() => setConfirmingDeactivation(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                    <Button
                      type="submit"
                      disabled={pending !== null || !activeDirty}
                    >
                      {pending === 'active'
                        ? 'Saving status…'
                        : 'Save active status'}
                    </Button>
                    {activeDirty ? (
                      <span className="text-sm text-muted-foreground">
                        Unsaved activation change
                      </span>
                    ) : null}
                  </div>
                )}
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">
                Profile activation is read-only because your account lacks
                users.manage.
              </p>
            )}
          </AdminPanel>

          <AdminPanel aria-labelledby="user-roles-heading">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
              <div>
                <h2
                  className="text-lg font-semibold tracking-tight"
                  id="user-roles-heading"
                >
                  Assigned roles
                </h2>
                <p>
                  Role changes have their own save action and do not alter
                  activation.
                </p>
              </div>
            </div>
            {canEditRoles && data.catalog ? (
              <form
                className="grid min-w-0 gap-4"
                method="post"
                onSubmit={saveRoles}
              >
                {data.catalog.roles.length ? (
                  <fieldset
                    className="grid min-w-0 gap-3 rounded-lg border p-3 sm:p-4 [&_legend]:px-1 [&_legend]:text-sm [&_legend]:font-semibold"
                    disabled={pending !== null}
                  >
                    <legend>Available roles</legend>
                    <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                      {data.catalog.roles.map((role) => (
                        <label
                          className="flex min-w-0 items-start gap-3 rounded-md border p-3 text-sm [&_small]:block [&_small]:text-muted-foreground"
                          key={role.id}
                        >
                          <Checkbox
                            className="mt-0.5"
                            checked={selectedRoleIds.includes(role.id)}
                            onCheckedChange={(checked) => {
                              setSelectedRoleIds((current) =>
                                checked === true
                                  ? [
                                      ...current.filter((id) => id !== role.id),
                                      role.id,
                                    ]
                                  : current.filter((id) => id !== role.id),
                              );
                              setRolesDirty(true);
                              setRolesError(null);
                              setRolesSuccess(null);
                            }}
                          />
                          <span>
                            <strong>{role.name}</strong>
                            <small>
                              <code>{role.code}</code>
                              {role.description ? ` · ${role.description}` : ''}
                            </small>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <EmptyRecords>
                    No roles exist yet. An authorized roles.manage administrator
                    must create a role before one can be assigned.
                  </EmptyRecords>
                )}
                <MutationMessage
                  error={rolesError}
                  conflict={rolesConflict}
                  success={rolesSuccess}
                  onReload={reloadDetails}
                />
                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  <Button
                    type="submit"
                    disabled={pending !== null || !rolesDirty}
                  >
                    {pending === 'roles'
                      ? 'Saving roles…'
                      : 'Save role assignments'}
                  </Button>
                  {rolesDirty ? (
                    <span className="text-sm text-muted-foreground">
                      Unsaved role change
                    </span>
                  ) : null}
                </div>
              </form>
            ) : (
              <>
                {data.user.roles.length ? (
                  <ul
                    className="flex list-none flex-wrap gap-2 p-0 [&>li]:flex [&>li]:min-w-0 [&>li]:flex-wrap [&>li]:items-center [&>li]:gap-1.5 [&>li]:rounded-md [&>li]:bg-muted [&>li]:px-2 [&>li]:py-1 [&>li>code]:text-xs [&>li>code]:text-muted-foreground grid list-none gap-1 p-0 text-sm"
                    aria-label="Current assigned roles"
                  >
                    {data.user.roles.map((role) => (
                      <li key={role.id}>
                        <span>{role.name}</span>
                        <code>{role.code}</code>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyRecords>
                    No roles are assigned to this user.
                  </EmptyRecords>
                )}
                <p className="text-sm text-muted-foreground">
                  {canManageUsers && !canReadRoles
                    ? 'Role editing also requires roles.read so the complete role catalog can be verified.'
                    : 'Role assignment is read-only because your account lacks users.manage.'}
                </p>
              </>
            )}
          </AdminPanel>
        </div>
      ) : null}
    </>
  );
}
