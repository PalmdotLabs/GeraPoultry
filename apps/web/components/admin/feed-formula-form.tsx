'use client';
import { useState } from 'react';
import { calculate } from '@/lib/operations';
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
  existing,
  originalBasis = '',
  originalWeights = {},
}: {
  existing?: string;
  originalBasis?: string;
  originalWeights?: Record<string, string>;
  ingredients: Array<{ id: string; name: string }>;
}) {
  const [weights, setWeights] = useState(originalWeights);
  const [basis, setBasis] = useState(originalBasis);
  const sum = Object.values(weights).reduce(
    (n, v) => calculate(n, v, 'add') ?? n,
    '0',
  );
  if (ingredients.length === 0)
    return (
      <EmptyRecords>
        Set up at least one feed ingredient before recording a formula.
      </EmptyRecords>
    );
  return (
    <OperationForm<FeedFormulaRequest>
      label="Save formula version"
      onSaved={() => {
        setWeights(originalWeights);
        setBasis(originalBasis);
      }}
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
        Formula name{' '}
        <Input
          name="name"
          defaultValue={existing}
          readOnly={!!existing}
          maxLength={120}
          required
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Recipe basis (kg)
        <Input
          name="basisKg"
          defaultValue={originalBasis}
          onChange={(e) => setBasis(e.target.value)}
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
              defaultValue={originalWeights[id]}
              onChange={(e) => setWeights({ ...weights, [id]: e.target.value })}
              inputMode="decimal"
              pattern="[0-9]+(\.[0-9]+)?"
              maxLength={40}
            />
          </FormFieldLabel>
        ))}
      </FormSection>
      <output className="col-span-full text-sm">
        Recipe total · {sum} kg {basis && ' / ' + basis + ' kg basis'}{' '}
        {basis &&
          calculate(basis, sum, 'subtract') !== '0' &&
          ' · Check the ingredient total'}
      </output>
      <p className="col-span-full text-sm">
        {existing
          ? 'This will save a new version. Previous batches keep their original costs.'
          : 'An existing name adds a version to that formula.'}
      </p>
    </OperationForm>
  );
}
