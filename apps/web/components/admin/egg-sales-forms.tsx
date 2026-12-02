'use client';
import { Input } from '@/components/ui/input';

import {
  eggSalesRequestSchema,
  type EggSalesRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

import {
  Choose,
  DateField,
  DecimalField,
  type Choice,
} from './operation-fields';

const schema = eggSalesRequestSchema;
const submit = adminApi.recordEggSaleActivity;

function CountField({
  name,
  label,
  allowZero = false,
}: {
  name: string;
  label: string;
  allowZero?: boolean;
}) {
  return (
    <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
      {label}
      <Input
        type="number"
        name={name}
        min={allowZero ? 0 : 1}
        max={2147483647}
        step={1}
        required
      />
    </label>
  );
}

export function CustomerForm() {
  return (
    <OperationForm<EggSalesRequest>
      label="Add customer"
      schema={schema}
      submit={submit}
      makeRequest={(f) => ({ action: 'customer', name: String(f.get('name')) })}
    >
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Customer name
        <Input name="name" maxLength={120} required />
      </label>
    </OperationForm>
  );
}

export function EggSaleForm({
  customers,
  grades,
  today,
}: {
  customers: Choice[];
  grades: Choice[];
  today: string;
}) {
  if (!customers.length || !grades.length)
    return <p>Add a customer and an egg grade before recording a sale.</p>;
  return (
    <OperationForm<EggSalesRequest>
      label="Record egg sale"
      schema={schema}
      submit={submit}
      makeRequest={(f, submissionId) => ({
        action: 'sale',
        submissionId,
        customerId: String(f.get('customer')),
        gradeId: String(f.get('grade')),
        soldOn: String(f.get('soldOn')),
        dueOn: String(f.get('dueOn')),
        terms: String(f.get('terms')),
        eggCount: Number(f.get('eggCount')),
        unitPrice: String(f.get('unitPrice')),
        trayType: f.get('trayType') === 'paper' ? 'paper' : 'plastic',
        trayCount: Number(f.get('trayCount')),
      })}
    >
      <Choose name="customer" label="Customer" choices={customers} />
      <Choose name="grade" label="Grade" choices={grades} />
      <DateField name="soldOn" label="Sale date" today={today} />
      <CountField name="eggCount" label="Egg quantity" />
      <DecimalField name="unitPrice" label="Price per egg (₹)" />
      <Choose
        name="trayType"
        label="Tray type"
        choices={[
          { id: 'plastic', name: 'Plastic' },
          { id: 'paper', name: 'Paper' },
        ]}
      />
      <CountField name="trayCount" label="Trays dispatched" allowZero />
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Payment terms
        <Input name="terms" required maxLength={120} />
      </label>
      <DateField name="dueOn" label="Due date" />
    </OperationForm>
  );
}

export function SalePaymentForm({
  sales,
  today,
}: {
  sales: Choice[];
  today: string;
}) {
  if (!sales.length)
    return <p>There are no sales with an outstanding amount.</p>;
  return (
    <OperationForm<EggSalesRequest>
      label="Record payment"
      schema={schema}
      submit={submit}
      makeRequest={(f, submissionId) => ({
        action: 'payment',
        submissionId,
        saleId: String(f.get('sale')),
        paidOn: String(f.get('paidOn')),
        amount: String(f.get('amount')),
      })}
    >
      <Choose name="sale" label="Open sale" choices={sales} />
      <DateField name="paidOn" label="Payment date" today={today} />
      <DecimalField name="amount" label="Payment amount (₹)" cents />
    </OperationForm>
  );
}

export function PlasticTrayForm({
  customers,
  canAdjust,
  today,
}: {
  customers: Choice[];
  canAdjust: boolean;
  today: string;
}) {
  if (!customers.length)
    return <p>Add a customer before posting tray activity.</p>;
  const kinds = [
    { id: 'good', name: 'Good return' },
    { id: 'damaged', name: 'Damaged return' },
  ];
  if (canAdjust)
    kinds.push({ id: 'adjustment', name: 'Reduce outstanding trays' });
  return (
    <OperationForm<EggSalesRequest>
      label="Record plastic tray activity"
      schema={schema}
      submit={submit}
      makeRequest={(f, submissionId) => ({
        action: 'plasticTray',
        submissionId,
        customerId: String(f.get('customer')),
        recordedOn: String(f.get('recordedOn')),
        quantity: Number(f.get('quantity')),
        kind:
          f.get('kind') === 'adjustment'
            ? 'adjustment'
            : f.get('kind') === 'damaged'
              ? 'damaged'
              : 'good',
      })}
    >
      <Choose name="customer" label="Tray customer" choices={customers} />
      <Choose name="kind" label="Tray activity" choices={kinds} />
      <DateField name="recordedOn" label="Tray activity date" today={today} />
      <CountField name="quantity" label="Plastic tray quantity" />
    </OperationForm>
  );
}

export function PaperTrayPurchaseForm({
  suppliers,
  today,
}: {
  suppliers: Choice[];
  today: string;
}) {
  if (!suppliers.length)
    return (
      <p>
        Add a supplier in Ingredient purchases before posting a paper tray
        purchase.
      </p>
    );
  return (
    <OperationForm<EggSalesRequest>
      label="Record paper tray purchase"
      schema={schema}
      submit={submit}
      makeRequest={(f, submissionId) => ({
        action: 'paperPurchase',
        submissionId,
        supplierId: String(f.get('supplier')),
        purchasedOn: String(f.get('purchasedOn')),
        quantity: Number(f.get('quantity')),
        purchaseCost: String(f.get('cost')),
      })}
    >
      <Choose name="supplier" label="Paper tray supplier" choices={suppliers} />
      <DateField
        name="purchasedOn"
        label="Paper tray purchase date"
        today={today}
      />
      <CountField name="quantity" label="Paper tray quantity" />
      <DecimalField name="cost" label="Paper tray purchase cost (₹)" />
    </OperationForm>
  );
}
