'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFieldLabel, FormSection } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';

import {
  feedFormulaRequestSchema,
  type FeedFormulaRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

export function FeedFormulaForm({
  ingredients,
}: {
  ingredients: Array<{ id: string; name: string }>;
}) {
  if (ingredients.length === 0)
    return (
      <EmptyRecords>
        Set up at least one feed ingredient before recording a formula.
      </EmptyRecords>
    );
  return (
    <OperationForm<FeedFormulaRequest>
      label="Save formula version"
      schema={feedFormulaRequestSchema}
      submit={adminApi.recordFeedFormula}
      makeRequest={(fields, submissionId) => ({
        name: String(fields.get('name')),
        basisKg: String(fields.get('basisKg')),
        submissionId,
        composition: ingredients.flatMap(({ id }) => {
          const quantityKg = String(fields.get(id)).trim();
          return quantityKg ? [{ ingredientId: id, quantityKg }] : [];
        }),
      })}
    >
      <FormFieldLabel>
        Formula name <Input name="name" maxLength={120} required />
      </FormFieldLabel>
      <FormFieldLabel>
        Recipe basis (kg)
        <Input
          name="basisKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </FormFieldLabel>
      <FormSection>
        <legend>Ingredient weights (kg)</legend>
        <p>
          Leave unused ingredients blank. The weights must add up to the recipe
          basis.
        </p>
        {ingredients.map(({ id, name }) => (
          <FormFieldLabel key={id}>
            {name}
            <Input
              name={id}
              inputMode="decimal"
              pattern="[0-9]+(\.[0-9]+)?"
              maxLength={40}
            />
          </FormFieldLabel>
        ))}
      </FormSection>
      <p>Use the same formula name to save a new version.</p>
    </OperationForm>
  );
}
