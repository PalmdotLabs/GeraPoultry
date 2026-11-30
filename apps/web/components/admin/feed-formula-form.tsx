'use client';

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
      <label className="field">
        Formula name <input name="name" maxLength={120} required />
      </label>
      <label className="field">
        Recipe basis (kg)
        <input
          name="basisKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </label>
      <fieldset className="flock-form-section">
        <legend>Ingredient weights (kg)</legend>
        <p>
          Leave unused ingredients blank. The weights must add up to the recipe
          basis.
        </p>
        {ingredients.map(({ id, name }) => (
          <label key={id} className="field">
            {name}
            <input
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
