'use client';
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
      <p>Set up at least one feed ingredient before recording a formula.</p>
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
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Formula name <Input name="name" maxLength={120} required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Recipe basis (kg)
        <Input
          name="basisKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </label>
      <fieldset className="m-0 grid min-w-0 gap-4 p-0 [&>legend]:mb-2 [&>legend]:text-sm [&>legend]:font-semibold">
        <legend>Ingredient weights (kg)</legend>
        <p>
          Leave unused ingredients blank. The weights must add up to the recipe
          basis.
        </p>
        {ingredients.map(({ id, name }) => (
          <label key={id} className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
            {name}
            <Input
              name={id}
              inputMode="decimal"
              pattern="[0-9]+(\.[0-9]+)?"
              maxLength={40}
            />
          </label>
        ))}
      </fieldset>
      <p>Use the same formula name to save a new version.</p>
    </OperationForm>
  );
}
