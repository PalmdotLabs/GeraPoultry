'use client';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export function ResetPasswordForm({ initialError }: { initialError: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(
    initialError
      ? 'This reset link is invalid or has expired. Request a new one.'
      : null,
  );
  const [sessionState, setSessionState] = useState<
    'loading' | 'ready' | 'missing'
  >(initialError ? 'missing' : 'loading');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (initialError) return;

    let active = true;
    const supabase = createSupabaseBrowserClient();
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSessionState(data.session ? 'ready' : 'missing');
    });

    return () => {
      active = false;
    };
  }, [initialError]);

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 12) {
      setError('Use at least 12 characters for your new password.');
      return;
    }
    if (password !== confirmation) {
      setError('The password confirmation does not match.');
      return;
    }

    setPending(true);
    const supabase = createSupabaseBrowserClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(
        'Your password could not be updated. Request a new reset link and try again.',
      );
      setPending(false);
      return;
    }

    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    router.replace('/login?reset=success');
    router.refresh();
  }

  if (sessionState === 'loading') {
    return (
      <FormFeedback  role="status">
        Checking your reset link…
      </FormFeedback>
    );
  }

  if (sessionState === 'missing') {
    return (
      <div className="grid min-w-0 gap-4">
        {error ? (
          <FormFeedback tone="error"  role="alert">
            {error}
          </FormFeedback>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Sign in again or request a new password reset link.
        </p>
        <Button asChild className="w-full"><Link
          
          href="/forgot-password"
        >
          Request a new link
        </Link></Button>
      </div>
    );
  }

  return (
    <form className="grid min-w-0 gap-4" method="post" onSubmit={resetPassword}>
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="new-password">New password</Label>
        <Input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-describedby="password-hint"
          required
          autoFocus
        />
        <p className="text-sm font-normal text-muted-foreground" id="password-hint">
          Use at least 12 characters.
        </p>
      </div>
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <Input
          id="confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          required
        />
      </div>
      {error ? (
        <FormFeedback tone="error"  role="alert">
          {error}
        </FormFeedback>
      ) : null}
      <Button
        className="w-full"
        type="submit"
        disabled={pending}
      >
        {pending ? 'Updating password…' : 'Update password'}
      </Button>
    </form>
  );
}
