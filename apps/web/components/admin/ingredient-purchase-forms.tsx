'use client';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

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
      <AdminPanel >
        <h2 className="text-lg font-semibold tracking-tight">Supplier setup</h2>
        <OperationForm<IngredientPurchaseRequest>
          label="Add supplier"
          schema={schema}
          submit={submit}
          makeRequest={(fields) => ({
            action: 'supplier',
            name: String(fields.get('name')),
          })}
        >
          <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
            Supplier name <Input name="name" required maxLength={120} />
          </label>
        </OperationForm>
      </AdminPanel>
      <AdminPanel >
        <h2 className="text-lg font-semibold tracking-tight">Ingredient setup</h2>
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
          <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
            Ingredient name <Input name="name" required maxLength={120} />
          </label>
          <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
            Low stock threshold (kg)
            <Input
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
      </AdminPanel>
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
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="purchase-ingredientId">Ingredient</Label>
        <NativeSelect
          id="purchase-ingredientId"
          name="ingredientId"
          required
          defaultValue=""
        >
          <NativeSelectOption value="">Choose an ingredient</NativeSelectOption>
          {ingredients.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>{' '}
      </div>
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="purchase-supplierId">Supplier</Label>
        <NativeSelect
          id="purchase-supplierId"
          name="supplierId"
          required
          defaultValue=""
        >
          <NativeSelectOption value="">Choose a supplier</NativeSelectOption>
          {suppliers.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>{' '}
      </div>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Purchase date <Input name="purchasedOn" type="date" required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Quantity (kg)
        <Input
          name="quantityKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Total purchase cost (₹)
        <Input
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
