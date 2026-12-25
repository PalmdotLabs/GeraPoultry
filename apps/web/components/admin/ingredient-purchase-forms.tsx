'use client';
import {
  materialPreview,
  brokerageMethods,
} from '@poultry/validation/quantities';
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
  brokers = [],
}: {
  brokers?: NamedRecord[];
  ingredients: NamedRecord[];
  suppliers: NamedRecord[];
  selectedIngredient?: string;
}) {
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [mode, setMode] = useState('total');
  const [source, setSource] = useState('total');
  const [broker, setBroker] = useState('');
  const [method, setMethod] = useState('fixed');
  const [value, setValue] = useState('');
  const price =
    source === 'total' ? { purchaseCost: cost } : { materialRate: cost };
  const brokerage = broker ? { brokerId: broker, method, value } : undefined;
  const base = materialPreview(qty, price);
  const preview = materialPreview(qty, price, brokerage);
  const display =
    mode === source
      ? cost
      : ((mode === 'total' ? base?.material : base?.rate) ?? '');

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
        setBroker('');
        setMode('total');
        setSource('total');
        setValue('');
        setMethod('fixed');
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
        ...price,
        brokerage: brokerage as Extract<
          IngredientPurchaseRequest,
          { action: 'purchase' }
        >['brokerage'],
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
      <input type="hidden" name="priceSource" value={source} />
      <input type="hidden" name="enteredPrice" value={cost} />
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
        Enter price as
        <FormSelect name="pricingMode" value={mode} onValueChange={setMode}>
          <option value="total">Total material cost</option>
          <option value="rate">Rate per kg</option>
        </FormSelect>
      </FormFieldLabel>
      <FormFieldLabel>
        {mode === 'total' ? 'Total purchase cost (₹)' : 'Rate per kg (₹)'}
        <Input
          value={display}
          name={mode === 'total' ? 'purchaseCost' : 'materialRate'}
          onChange={(e) => {
            setSource(mode);
            setCost(e.target.value);
          }}
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          required
          maxLength={40}
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Broker (optional)
        <FormSelect
          name="brokerId"
          value={broker}
          allowEmpty
          onValueChange={setBroker}
          placeholder="Direct purchase"
        >
          {brokers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </FormSelect>
      </FormFieldLabel>
      {broker && (
        <>
          <FormFieldLabel>
            Brokerage method
            <FormSelect
              name="brokerageMethod"
              value={method}
              onValueChange={setMethod}
            >
              {brokerageMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </FormSelect>
          </FormFieldLabel>
          <FormFieldLabel>
            Brokerage {method === 'percent' ? '(%)' : '(₹)'}
            <Input
              inputMode="decimal"
              required
              maxLength={40}
              name="brokerageValue"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </FormFieldLabel>
        </>
      )}
      {base && (
        <output className="col-span-full rounded-md bg-muted p-3 text-sm">
          Material ₹{base.material} · ₹{base.rate} per kg{' '}
          {broker && preview && (
            <>
              {' '}
              · Brokerage ₹{preview.fee}{' '}
              <strong>
                {' '}
                · Stock cost ₹{preview.total} (₹{preview.unit}/kg)
              </strong>
            </>
          )}
        </output>
      )}
    </OperationForm>
  );
}
