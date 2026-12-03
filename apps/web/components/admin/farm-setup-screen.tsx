'use client';
import Link from 'next/link';
import { FormField } from '@/components/admin/form-layout';
import type { AdminRead } from '@/lib/server/admin-read';
import type { FarmSetupRecord } from '@poultry/validation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Button } from '@/components/ui/button';

import { useState, type FormEvent } from 'react';
import { ApiClientError } from '@poultry/api-client';
import { createFarmSetupRecordRequestSchema } from '@poultry/validation';
import { adminApi } from './admin-api';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminData } from './use-admin-data';

const labels = {
  sheds: { list: 'Sheds', record: 'shed', input: 'Shed name' },
  breeds: { list: 'Breeds', record: 'breed', input: 'Breed name' },
  'egg-grades': {
    list: 'Egg grades',
    record: 'egg grade',
    input: 'Egg grade name',
  },
};

export function FarmSetupPanel({
  kind,
  result,
  canCreate,
  adding,
}: {
  kind: keyof typeof labels;
  result: AdminRead<FarmSetupRecord[]>;
  canCreate: boolean;
  adding: boolean;
}) {
  const label = labels[kind];
  const showHeading = kind !== 'sheds';
  const { data, loading, error, terminalStatus, handleError, reload } =
    useAdminData(result, `/farm-setup/${kind}${adding ? '?entry=new' : ''}`);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidName, setInvalidName] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);

  async function createRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || loading) return;

    const input = createFarmSetupRecordRequestSchema.safeParse({ name });
    setSavedName(null);
    setFormError(null);
    setInvalidName(false);
    if (!input.success) {
      setFormError('Enter a name between 1 and 120 characters.');
      setInvalidName(true);
      return;
    }

    setPending(true);
    try {
      const record = await adminApi.createFarmSetupRecord(kind, input.data);
      setName('');
      setSavedName(record.name);
      reload();
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.code === 'CONFLICT') {
        setFormError(`A ${label.record} with that name already exists.`);
        setInvalidName(true);
      } else {
        setFormError(
          handleError(caught, `Could not add the ${label.record}. Try again.`, {
            source: 'mutation',
          }),
        );
      }
    } finally {
      setPending(false);
    }
  }

  const inputId = `farm-setup-${kind}-name`;
  const errorId = `${inputId}-error`;

  return (
    <AdminPanel
      aria-labelledby={showHeading ? `${kind}-heading` : undefined}
      aria-label={
        showHeading ? undefined : adding ? 'New shed' : 'Configured sheds'
      }
      className={adding ? 'max-w-xl' : undefined}
    >
      {showHeading && (
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
          <h2
            className="text-lg font-semibold tracking-tight"
            id={`${kind}-heading`}
          >
            {adding ? label.input : label.list}
          </h2>
        </div>
      )}

      {terminalStatus === 'forbidden' && (
        <AdminForbiddenState permission="farm.setup.read" />
      )}
      {terminalStatus === 'redirecting' && (
        <AdminLoadingState
          title="Your session has expired"
          description="Returning you to sign in."
          redirecting
        />
      )}
      {terminalStatus === null && (
        <>
          {loading && data === null && (
            <AdminLoadingState title={`Loading ${kind}`} />
          )}
          {error && (
            <AdminErrorState
              title={`Could not load ${kind}`}
              message={error}
              onRetry={reload}
            />
          )}
          {!adding && data && (
            <div aria-busy={loading}>
              {data.length > 0 ? (
                <ul
                  className="grid list-none divide-y border-y p-0 text-sm [&>li]:flex [&>li]:flex-wrap [&>li]:items-center [&>li]:justify-between [&>li]:gap-2 [&>li]:py-2.5"
                  aria-label={label.list}
                >
                  {data.map((record) => (
                    <li key={record.id}>
                      <span>{record.name}</span>
                      {kind === 'sheds' && (
                        <Link
                          href={`/sheds/${record.id}`}
                          className="text-primary hover:underline"
                          aria-label={`View ${record.name}`}
                        >
                          View shed
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyRecords>No {kind} added yet.</EmptyRecords>
              )}
            </div>
          )}

          {adding && canCreate && (data !== null || savedName !== null) && (
            <form
              className="grid min-w-0 gap-4 "
              method="post"
              onSubmit={createRecord}
            >
              <FormField>
                <Label htmlFor={inputId}>{label.input}</Label>
                <Input
                  id={inputId}
                  name="name"
                  type="text"
                  autoComplete="off"
                  required
                  maxLength={120}
                  value={name}
                  readOnly={pending || data === null}
                  aria-invalid={invalidName || undefined}
                  aria-describedby={invalidName ? errorId : undefined}
                  onChange={(event) => {
                    setName(event.target.value);
                    setFormError(null);
                    setInvalidName(false);
                    setSavedName(null);
                  }}
                />
              </FormField>
              {formError && (
                <FormFeedback
                  tone="error"
                  id={errorId}

                  role="alert"
                >
                  {formError}
                </FormFeedback>
              )}
              {savedName && (
                <FormFeedback tone="success" role="status">
                  Added {savedName}.
                </FormFeedback>
              )}
              <div className="flex flex-wrap items-center gap-3 ">
                <Button
                  type="submit"
                  disabled={pending || loading || data === null}
                >
                  {pending ? 'Adding…' : `Add ${label.record}`}
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </AdminPanel>
  );
}
