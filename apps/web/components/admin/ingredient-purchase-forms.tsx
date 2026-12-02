'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';

import {
  ingredientPurchaseRequestSchema,
  type IngredientPurchaseRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

type NamedRecord = { id: string; name: string };
const schema = ingredientPurchaseRequestSchema;
const submit = adminApi.recordIngredientPurchase;

export function SupplierForm() {
  return (
    <OperationForm<IngredientPurchaseRequest>
      label="Add supplier"
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'supplier',
        name: String(fields.get('name')),
      })}
    >
      <FormFieldLabel>
        Supplier name <Input name="name" required maxLength={120} />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function IngredientSetupForm({
  ingredient,
}: {
  ingredient?: { name: string; low_stock_kg: number | null };
}) {
  return (
    <OperationForm<IngredientPurchaseRequest>
      label={ingredient ? 'Save threshold' : 'Add ingredient'}
      reset={!ingredient}
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'ingredient',
        name: ingredient?.name ?? String(fields.get('name')),
        thresholdKg: String(fields.get('thresholdKg')).trim() || undefined,
      })}
    >
      {!ingredient && (
        <FormFieldLabel>
          Ingredient name <Input name="name" required maxLength={120} />
        </FormFieldLabel>
      )}
      <FormFieldLabel>
        Low stock threshold (kg)
        <Input
          name="thresholdKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          defaultValue={ingredient?.low_stock_kg ?? ''}
        />
        <span className="text-muted-foreground">
          Leave blank to turn off the low-stock indicator.
        </span>
      </FormFieldLabel>
    </OperationForm>
  );
}

export function IngredientPurchaseForm({
  ingredients,
  suppliers,
  selectedIngredient,
}: {
  ingredients: NamedRecord[];
  suppliers: NamedRecord[];
  selectedIngredient?: string;
}) {
  if (ingredients.length === 0 || suppliers.length === 0)
    return (
      <EmptyRecords>
        Set up an ingredient and supplier before recording a purchase.
      </EmptyRecords>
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
      <FormField>
        <Label htmlFor="purchase-ingredientId">Ingredient</Label>
        <NativeSelect
          id="purchase-ingredientId"
          name="ingredientId"
          required
          defaultValue={selectedIngredient ?? ''}
        >
          <NativeSelectOption value="">Choose an ingredient</NativeSelectOption>
          {ingredients.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>{' '}
      </FormField>
      <FormField>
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
      </FormField>
      <FormFieldLabel>
        Purchase date <Input name="purchasedOn" type="date" required />
      </FormFieldLabel>
      <FormFieldLabel>
        Quantity (kg)
        <Input
          name="quantityKg"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Total purchase cost (₹)
        <Input
          name="purchaseCost"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </FormFieldLabel>
    </OperationForm>
  );
}
