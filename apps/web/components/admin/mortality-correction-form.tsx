'use client';

import {
  correctFlockMortalityRequestSchema,
  type CorrectFlockMortalityRequest,
} from '@poultry/validation';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormFieldLabel } from './form-layout';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

export function MortalityCorrectionForm({
  flockId,
  mortalityId,
  version,
  currentCount,
}: {
  flockId: string;
  mortalityId: string;
  version: number;
  currentCount: number;
}) {
  return (
    <OperationForm<CorrectFlockMortalityRequest>
      label="Save correction"
      schema={correctFlockMortalityRequestSchema}
      submit={(input) => adminApi.correctFlockMortality(flockId, input)}
      makeRequest={(fields, submissionId) => ({
        mortalityId,
        expectedVersion: version,
        birdCount: Number(fields.get('birdCount')),
        reason: String(fields.get('reason')),
        submissionId,
      })}
    >
      <FormFieldLabel>
        Corrected bird count
        <Input
          type="number"
          name="birdCount"
          defaultValue={currentCount}
          min="1"
          step="1"
          required
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Reason for correction
        <Textarea name="reason" maxLength={500} required />
      </FormFieldLabel>
    </OperationForm>
  );
}
