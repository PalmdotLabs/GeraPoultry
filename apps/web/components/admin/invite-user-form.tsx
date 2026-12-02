'use client';
import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { User } from '@poultry/validation';
import { adminApi } from './admin-api';
import { PageHeader } from './page-header';
import { AdminForbiddenState, AdminLoadingState } from './admin-states';
import { useAdminApiErrors } from './use-admin-data';

export function InviteUserForm({ canReadUsers }: { canReadUsers: boolean }) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [invitedUser, setInvitedUser] = useState<User | null>(null);
  const { handleError, terminalStatus } = useAdminApiErrors('/users/invite');

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedDisplayName = displayName.trim();

    setError(null);
    setValidationError(null);
    setInvitedUser(null);

    if (!normalizedEmail || normalizedEmail.length > 254) {
      setValidationError(
        'Enter a valid email address of no more than 254 characters.',
      );
      return;
    }
    if (!normalizedDisplayName || normalizedDisplayName.length > 120) {
      setValidationError('Enter a display name between 1 and 120 characters.');
      return;
    }

    setPending(true);
    try {
      const user = await adminApi.inviteUser({
        email: normalizedEmail,
        displayName: normalizedDisplayName,
      });
      setEmail('');
      setDisplayName('');
      setInvitedUser(user);
    } catch (caught) {
      setError(
        handleError(caught, 'The invitation could not be sent. Try again.', {
          source: 'mutation',
        }),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Invite a user"
        description="Send a Supabase email invitation without creating or sharing a plaintext password."
        actions={
          canReadUsers ? (
            <Button asChild variant="outline"><Link  href="/users">
              Back to users
            </Link></Button>
          ) : undefined
        }
      />

      {terminalStatus === 'forbidden' ? (
        <AdminForbiddenState permission="users.manage" />
      ) : null}
      {terminalStatus === 'redirecting' ? (
        <AdminLoadingState
          title="Your session has expired"
          description="Taking you to sign in before returning to the invitation form."
          redirecting
        />
      ) : null}

      {terminalStatus === null ? (
        <AdminPanel
          
          aria-labelledby="invite-form-heading"
        >
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <div>
              <h2 className="text-lg font-semibold tracking-tight" id="invite-form-heading">Invitation details</h2>
              <p>
                The recipient will use the emailed Auth link to establish their
                credentials. No role is assigned by default.
              </p>
            </div>
          </div>

          {invitedUser ? (
            <FormFeedback tone="success"  role="status">
              <p>
                <strong>
                  Invitation created for {invitedUser.displayName}.
                </strong>
              </p>
              <p>
                The invitation email is handled by Supabase.{' '}
                {canReadUsers ? (
                  <>
                    Review the{' '}
                    <Link href={`/users/${invitedUser.id}`}>
                      invited user&apos;s live details
                    </Link>
                    .
                  </>
                ) : (
                  'No user detail link is shown because your account cannot read the user directory.'
                )}
              </p>
            </FormFeedback>
          ) : null}

          {error ? (
            <FormFeedback tone="error"  role="alert">
              <p>{error}</p>
              {error.includes('audit') ? (
                <p>
                  The invitation may already exist in Auth. Reconcile the user
                  directory before sending another invitation.
                </p>
              ) : null}
            </FormFeedback>
          ) : null}
          {validationError ? (
            <FormFeedback tone="error"  role="alert">
              {validationError}
            </FormFeedback>
          ) : null}

          <form className="grid min-w-0 gap-4" method="post" onSubmit={invite}>
            <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
              <Label htmlFor="invite-email">Email address</Label>
              <Input
                id="invite-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="off"
                required
                maxLength={254}
                value={email}
                disabled={pending}
                aria-invalid={Boolean(validationError && !email.trim())}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setValidationError(null);
                  setError(null);
                }}
              />
              <p className="text-sm font-normal text-muted-foreground">
                The invitation will be sent to this normalized, lower-case
                address.
              </p>
            </div>

            <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
              <Label htmlFor="invite-display-name">Display name</Label>
              <Input
                id="invite-display-name"
                name="displayName"
                type="text"
                autoComplete="off"
                required
                maxLength={120}
                value={displayName}
                disabled={pending}
                aria-invalid={Boolean(validationError && !displayName.trim())}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  setValidationError(null);
                  setError(null);
                }}
              />
              <p className="text-sm font-normal text-muted-foreground">
                Use 1–120 characters after trimming surrounding spaces.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <Button
                
                type="submit"
                disabled={pending}
              >
                {pending ? 'Sending invitation…' : 'Send invitation'}
              </Button>
              {canReadUsers ? (
                <Link className="font-medium text-primary underline underline-offset-4 hover:text-foreground" href="/users">
                  Cancel
                </Link>
              ) : null}
            </div>
          </form>
        </AdminPanel>
      ) : null}
    </>
  );
}
