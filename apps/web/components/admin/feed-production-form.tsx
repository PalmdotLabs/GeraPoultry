'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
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
    return (
      <EmptyRecords>
        Save a feed formula before recording production.
      </EmptyRecords>
    );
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
      <FormField>
        <Label htmlFor="feed-batch-recipe">Formula version</Label>
        <FormSelect
          id="feed-batch-recipe"
          name="formulaVersionId"
          defaultValue=""
          required
          placeholder="Choose a formula version"
        >
          {versions.map(({ id, name, version }) => (
            <SelectItem key={id} value={id}>
              {name} · Version {version}
            </SelectItem>
          ))}
        </FormSelect>
      </FormField>
      <FormField>
        <DatePicker
          label="Production date"
          name="producedOn"
          defaultValue={date}
          required
        />
      </FormField>
      <FormFieldLabel>
        Batch weight (kg)
        <Input
          name="producedKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </FormFieldLabel>
    </OperationForm>
  );
}
