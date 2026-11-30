'use client';

import {
  ingredientPurchaseRequestSchema,
  type IngredientPurchaseRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

type NamedRecord = { id: string; name: string };
const schema = ingredientPurchaseRequestSchema;
const submit = adminApi.recordIngredientPurchase;

export function IngredientPurchaseSetup() {
  return (
    <>
      <section className="admin-panel admin-form-panel">
        <h2>Supplier setup</h2>
        <OperationForm<IngredientPurchaseRequest>
          label="Add supplier"
          schema={schema}
          submit={submit}
          makeRequest={(fields) => ({
            action: 'supplier',
            name: String(fields.get('name')),
          })}
        >
          <label className="field">
            Supplier name <input name="name" required maxLength={120} />
          </label>
        </OperationForm>
      </section>
      <section className="admin-panel admin-form-panel">
        <h2>Ingredient setup</h2>
        <OperationForm<IngredientPurchaseRequest>
          label="Save ingredient"
          schema={schema}
          submit={submit}
          makeRequest={(fields) => ({
            action: 'ingredient',
            name: String(fields.get('name')),
            thresholdKg: String(fields.get('thresholdKg')).trim() || undefined,
          })}
        >
          <label className="field">
            Ingredient name <input name="name" required maxLength={120} />
          </label>
          <label className="field">
            Low stock threshold (kg)
            <input
              name="thresholdKg"
              inputMode="decimal"
              pattern="[0-9]+(\.[0-9]+)?"
              maxLength={40}
            />
          </label>
          <p>
            To update a threshold, enter the existing ingredient name. A blank
            threshold turns off the indicator.
          </p>
        </OperationForm>
      </section>
    </>
  );
}

export function IngredientPurchaseForm({
  ingredients,
  suppliers,
}: {
  ingredients: NamedRecord[];
  suppliers: NamedRecord[];
}) {
  if (ingredients.length === 0 || suppliers.length === 0)
    return (
      <p>Set up an ingredient and supplier before recording a purchase.</p>
    );

  return (
    <OperationForm<IngredientPurchaseRequest>
      label="Record purchase"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'purchase',
        submissionId,
        ingredientId: String(fields.get('ingredientId')),
        supplierId: String(fields.get('supplierId')),
        purchasedOn: String(fields.get('purchasedOn')),
        quantityKg: String(fields.get('quantityKg')),
        purchaseCost: String(fields.get('purchaseCost')),
      })}
    >
      <div className="field">
        <label htmlFor="purchase-ingredientId">Ingredient</label>
        <select
          id="purchase-ingredientId"
          name="ingredientId"
          required
          defaultValue=""
        >
          <option value="">Choose an ingredient</option>
          {ingredients.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>{' '}
      </div>
      <div className="field">
        <label htmlFor="purchase-supplierId">Supplier</label>
        <select
          id="purchase-supplierId"
          name="supplierId"
          required
          defaultValue=""
        >
          <option value="">Choose a supplier</option>
          {suppliers.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>{' '}
      </div>
      <label className="field">
        Purchase date <input name="purchasedOn" type="date" required />
      </label>
      <label className="field">
        Quantity (kg)
        <input
          name="quantityKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </label>
      <label className="field">
        Total purchase cost (₹)
        <input
          name="purchaseCost"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </label>
    </OperationForm>
  );
}
