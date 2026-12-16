'use client';
import { FormFields, FormSection } from '@/components/admin/form-layout';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Button } from '@/components/ui/button';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useOverlayForm } from './workspace-overlay';
import { ApiClientError } from '@poultry/api-client';

export class FormSaveError extends Error {
  override name = 'FormSaveError';
}

export function OperationForm<Input, Result = unknown>({
  children,
  label,
  makeRequest,
  schema,
  submit,
  reset = true,
  onSaved,
  savedMessage,
  disabled,
}: {
  children: ReactNode;
  label: string;
  makeRequest: (fields: FormData, submissionId: string) => Input;
  schema: {
    safeParse(
      input: Input,
    ):
      | { success: true; data: Input }
      | { success: false; error: { issues: readonly { message: string }[] } };
  };
  submit: (input: Input) => Promise<Result>;
  reset?: boolean;
  onSaved?: (result: Result, input: Input) => void;
  savedMessage?: string | ((result: Result, input: Input) => string);
  disabled?: boolean;
}) {
  const router = useRouter();
  const overlay = useOverlayForm();
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || disabled) return;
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
      setError(
        [...new Set(result.error.issues.map(({ message }) => message))].join(
          ' ',
        ) || 'Check the values entered and try again.',
      );
      return;
    }

    busy.current = true;
    setPending(true);
    overlay?.pending(true);
    attempt.current = { payload, id };
    try {
      const record = await submit(result.data);
      attempt.current = null;
      if (reset) {
        form.reset();
        setRevision((n) => n + 1);
      }
      onSaved?.(record, result.data);
      overlay?.saved(
        typeof savedMessage === 'function'
          ? savedMessage(record, result.data)
          : (savedMessage ?? 'Saved.'),
      );
      setSaved(true);
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? [
              caught.message,
              ...new Set(caught.issues.map(({ message }) => message)),
            ].join(' ')
          : caught instanceof FormSaveError
            ? caught.message
            : 'The record could not be saved. Try again.',
      );
    } finally {
      busy.current = false;
      setPending(false);
      overlay?.pending(false);
    }
  }

  return (
    <form
      className="operation-form grid min-w-0 gap-4"
      method="post"
      onSubmit={save}
      onChange={() => {
        setSaved(false);
        setError('');
      }}
    >
      {error && (
        <FormFeedback tone="error" role="alert">
          {error}
        </FormFeedback>
      )}
      {saved && (
        <FormFeedback tone="success" role="status">
          Saved.
        </FormFeedback>
      )}
      <FormSection disabled={pending}>
        <legend className="sr-only">{label}</legend>
        <FormFields key={revision}>{children}</FormFields>
        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          {overlay && (
            <Button type="button" variant="outline" onClick={overlay.cancel}>
              Cancel
            </Button>
          )}
          <Button
            className={overlay ? undefined : 'max-sm:w-full'}
            type="submit"
            disabled={disabled}
          >
            {pending ? 'Saving…' : label}
          </Button>
        </div>
      </FormSection>
    </form>
  );
}
