'use client';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';

import {
  feedProductionRequestSchema,
  type FeedProductionRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

export function FeedProductionForm({
  versions,
  date,
}: {
  versions: { id: string; name: string; version: number }[];
  date: string;
}) {
  if (!versions.length)
    return <p>Save a feed formula before recording production.</p>;
  return (
    <OperationForm<FeedProductionRequest>
      label="Record feed batch"
      schema={feedProductionRequestSchema}
      submit={adminApi.recordFeedProduction}
      makeRequest={(fields, submissionId) => ({
        formulaVersionId: String(fields.get('formulaVersionId')),
        producedOn: String(fields.get('producedOn')),
        producedKg: String(fields.get('producedKg')),
        submissionId,
      })}
    >
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="feed-batch-recipe">Formula version</Label>
        <NativeSelect
          id="feed-batch-recipe"
          name="formulaVersionId"
          defaultValue=""
          required
        >
          <NativeSelectOption value="">Choose a formula version</NativeSelectOption>
          {versions.map(({ id, name, version }) => (
            <NativeSelectOption key={id} value={id}>
              {name} · Version {version}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Production date
        <Input type="date" name="producedOn" defaultValue={date} required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Batch weight (kg)
        <Input
          name="producedKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </label>
    </OperationForm>
  );
}
