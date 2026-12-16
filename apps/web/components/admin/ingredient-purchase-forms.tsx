'use client';
import { calculate } from '@/lib/operations';
import { currentFarmDate } from '@/lib/server/report-date';
import { useState } from 'react';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';

import {
  ingredientPurchaseRequestSchema,
  type IngredientPurchaseRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

type NamedRecord = { id: string; name: string };
const schema = ingredientPurchaseRequestSchema;
const submit = adminApi.recordIngredientPurchase;

export function SupplierForm({
  onCreated,
}: { onCreated?: (choice: NamedRecord) => void } = {}) {
  return (
    <OperationForm<IngredientPurchaseRequest, { id: string }>
      label="Add supplier"
      onSaved={(record, input) => {
        if (input.action === 'supplier')
          onCreated?.({ id: record.id, name: input.name });
      }}
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'supplier',
        name: String(fields.get('name')),
      })}
    >
      <FormFieldLabel>
        Supplier name{' '}
        <Input name="name" required maxLength={120} data-initial-focus />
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
          Ingredient name{' '}
          <Input name="name" required maxLength={120} data-initial-focus />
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
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const rate = calculate(cost, qty, 'rate');

  if (ingredients.length === 0 || suppliers.length === 0)
    return (
      <EmptyRecords>
        Set up an ingredient and supplier before recording a purchase.
      </EmptyRecords>
    );

  return (
    <OperationForm<IngredientPurchaseRequest>
      label="Record purchase"
      onSaved={() => {
        setQty('');
        setCost('');
      }}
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
        <FormSelect
          id="purchase-ingredientId"
          name="ingredientId"
          required
          defaultValue={selectedIngredient ?? ''}
          placeholder="Choose an ingredient"
        >
          {ingredients.map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </FormSelect>{' '}
      </FormField>
      <FormField>
        <Label htmlFor="purchase-supplierId">Supplier</Label>
        <FormSelect
          id="purchase-supplierId"
          name="supplierId"
          required
          defaultValue=""
          placeholder="Choose a supplier"
        >
          {suppliers.map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </FormSelect>{' '}
      </FormField>
      <FormField>
        <DatePicker
          label="Purchase date"
          name="purchasedOn"
          defaultValue={currentFarmDate()}
          required
        />
      </FormField>
      <FormFieldLabel>
        Quantity (kg)
        <Input
          name="quantityKg"
          onChange={(e) => setQty(e.target.value)}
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
          onChange={(e) => setCost(e.target.value)}
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </FormFieldLabel>
      {rate && <output>Purchase rate · ₹{rate} per kg</output>}{' '}
    </OperationForm>
  );
}
