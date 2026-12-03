'use client';

import Link from 'next/link';
import { ApiClientError } from '@poultry/api-client';
import {
  createFarmSetupRecordRequestSchema,
  type FarmSetupRecord,
} from '@poultry/validation';
import type { AdminRead } from '@/lib/server/admin-read';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Input } from '@/components/ui/input';
import { FormFieldLabel } from './form-layout';
import { FormSaveError, OperationForm } from './operation-form';
import { adminApi } from './admin-api';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminApiErrors, useAdminData } from './use-admin-data';

const labels = {
  sheds: { list: 'Sheds', record: 'shed', input: 'Shed name' },
  breeds: { list: 'Breeds', record: 'breed', input: 'Breed name' },
  'egg-grades': {
    list: 'Egg grades',
    record: 'egg grade',
    input: 'Egg grade name',
  },
};

type SetupKind = keyof typeof labels;

export function AddFarmSetupRecord({
  kind,
  onCreated,
}: {
  kind: SetupKind;
  onCreated?: (record: FarmSetupRecord) => void;
}) {
  const label = labels[kind];
  const { handleError, terminalStatus } = useAdminApiErrors(
    `/farm-setup/${kind}?entry=new`,
  );
  return (
    <OperationForm<{ name: string }, FarmSetupRecord>
      label={`Add ${label.record}`}
      schema={createFarmSetupRecordRequestSchema}
      makeRequest={(fields) => ({ name: String(fields.get('name')) })}
      submit={async (record) => {
        try {
          return await adminApi.createFarmSetupRecord(kind, record);
        } catch (caught) {
          if (caught instanceof ApiClientError && caught.code === 'CONFLICT') {
            throw new FormSaveError(
              `A ${label.record} with that name already exists.`,
            );
          }
          throw new FormSaveError(
            handleError(
              caught,
              `Could not add the ${label.record}. Try again.`,
              { source: 'mutation' },
            ),
          );
        }
      }}
      onSaved={onCreated}
      savedMessage={(record) => `Added ${record.name}.`}
      disabled={terminalStatus === 'redirecting'}
    >
      <FormFieldLabel>
        {label.input}
        <Input
          name="name"
          data-initial-focus
          autoComplete="off"
          required
          maxLength={120}
        />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function FarmSetupPanel({
  kind,
  result,
}: {
  kind: SetupKind;
  result: AdminRead<FarmSetupRecord[]>;
}) {
  const label = labels[kind];
  const { data, loading, error, terminalStatus, reload } = useAdminData(
    result,
    `/farm-setup/${kind}`,
  );
  return (
    <AdminPanel aria-label={label.list}>
      {terminalStatus === 'forbidden' ? (
        <AdminForbiddenState permission="farm.setup.read" />
      ) : loading && data === null ? (
        <AdminLoadingState title={`Loading ${kind}`} />
      ) : error ? (
        <AdminErrorState
          title={`Could not load ${kind}`}
          message={error}
          onRetry={reload}
        />
      ) : data?.length ? (
        <ul
          aria-busy={loading}
          className="grid list-none divide-y p-0 text-sm [&>li]:flex [&>li]:flex-wrap [&>li]:items-center [&>li]:justify-between [&>li]:gap-2 [&>li]:py-2.5"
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
        <EmptyRecords>No {label.list.toLowerCase()} added yet.</EmptyRecords>
      )}
    </AdminPanel>
  );
}
