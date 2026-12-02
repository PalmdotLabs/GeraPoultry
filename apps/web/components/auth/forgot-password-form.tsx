'use client';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Button } from '@/components/ui/button';

import { useState, type FormEvent } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function requestRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    setError(null);

    const supabase = createSupabaseBrowserClient();
    const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      },
    );

    setPending(false);
    if (recoveryError) {
      setError('A recovery email could not be requested. Try again.');
      return;
    }

    setMessage(
      'If this email belongs to an account, a password reset link is on its way.',
    );
  }

  return (
    <form className="grid min-w-0 gap-4" method="post" onSubmit={requestRecovery}>
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="email">Email address</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          autoFocus
        />
      </div>
      {message ? (
        <FormFeedback tone="success"  role="status">
          {message}
        </FormFeedback>
      ) : null}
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
        {pending ? 'Requesting reset link…' : 'Send reset link'}
      </Button>
    </form>
  );
}
