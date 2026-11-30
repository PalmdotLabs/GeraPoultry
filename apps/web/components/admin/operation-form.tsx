'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ApiClientError } from '@poultry/api-client';

export function OperationForm<Input>({
  children,
  label,
  makeRequest,
  schema,
  submit,
  reset = true,
  onSaved,
}: {
  children: ReactNode;
  label: string;
  makeRequest: (fields: FormData, submissionId: string) => Input;
  schema: {
    safeParse(
      input: Input,
    ): { success: true; data: Input } | { success: false };
  };
  submit: (input: Input) => Promise<unknown>;
  reset?: boolean;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setError('');
    setSaved(false);

    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = JSON.stringify([...fields]);
    const id =
      attempt.current?.payload === payload
        ? attempt.current.id
        : crypto.randomUUID();
    const result = schema.safeParse(makeRequest(fields, id));
    if (!result.success) {
      setError('Check the values entered and try again.');
      return;
    }

    busy.current = true;
    setPending(true);
    attempt.current = { payload, id };
    try {
      await submit(result.data);
      attempt.current = null;
      if (reset) form.reset();
      onSaved?.();
      setSaved(true);
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : 'The record could not be saved. Try again.',
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form
      className="admin-form"
      method="post"
      onSubmit={save}
      onChange={() => {
        setSaved(false);
        setError('');
      }}
    >
      {error && (
        <p className="form-message form-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="form-message form-success" role="status">
          Saved.
        </p>
      )}
      <fieldset className="flock-form-section" disabled={pending}>
        <legend className="sr-only">{label}</legend>
        <div className="flock-fields">{children}</div>
        <button className="button button-primary" type="submit">
          {pending ? 'Saving…' : label}
        </button>
      </fieldset>
    </form>
  );
}
