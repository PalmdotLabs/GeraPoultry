'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { useState } from 'react';

import {
  eggSalesRequestSchema,
  type EggSalesRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';
import { ChoiceWithSetup } from './choice-with-setup';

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
    <FormFieldLabel>
      {label}
      <Input
        type="number"
        name={name}
        min={allowZero ? 0 : 1}
        max={2147483647}
        step={1}
        defaultValue={allowZero ? 0 : undefined}
        required
      />
    </FormFieldLabel>
  );
}

export function CustomerForm({
  onCreated,
}: { onCreated?: (choice: Choice) => void } = {}) {
  return (
    <OperationForm<EggSalesRequest, { id: string }>
      label="Add customer"
      onSaved={(record, input) => {
        if (input.action === 'customer')
          onCreated?.({ id: record.id, name: input.name });
      }}
      schema={schema}
      submit={submit}
      makeRequest={(f) => ({ action: 'customer', name: String(f.get('name')) })}
    >
      <FormFieldLabel>
        Customer name
        <Input name="name" maxLength={120} required data-initial-focus />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function EggSaleForm({
  customers,
  grades,
  today,
  canManage,
}: {
  customers: Choice[];
  grades: Choice[];
  today: string;
  canManage?: boolean;
}) {
  if (!grades.length || (!customers.length && !canManage))
    return (
      <EmptyRecords>
        Add a customer and an egg grade before recording a sale.
      </EmptyRecords>
    );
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
        plasticTrayCount: Number(f.get('plasticTrayCount')),
        paperTrayCount: Number(f.get('paperTrayCount')),
      })}
    >
      <ChoiceWithSetup
        name="customer"
        label="Customer"
        choices={customers}
        setup={
          canManage
            ? {
                label: 'Add customer',
                form: (onCreated) => <CustomerForm onCreated={onCreated} />,
              }
            : undefined
        }
      />
      <Choose name="grade" label="Grade" choices={grades} />
      <DateField name="soldOn" label="Sale date" today={today} />
      <CountField name="eggCount" label="Egg quantity" />
      <DecimalField name="unitPrice" label="Price per egg (₹)" />
      <CountField
        name="plasticTrayCount"
        label="Plastic trays dispatched"
        allowZero
      />
      <CountField
        name="paperTrayCount"
        label="Paper trays dispatched"
        allowZero
      />
      <FormFieldLabel>
        Payment terms
        <Input name="terms" required maxLength={120} />
      </FormFieldLabel>
      <DateField name="dueOn" label="Due date" />
    </OperationForm>
  );
}

export function SalePaymentForm({
  sales,
  today,
  selectedSale,
}: {
  sales: (Choice & { outstanding: string })[];
  selectedSale?: string;
  today: string;
}) {
  const [saleId, setSaleId] = useState(selectedSale ?? '');
  const sale = sales.find(({ id }) => id === saleId);
  if (!sales.length)
    return (
      <EmptyRecords>
        There are no sales with an outstanding amount.
      </EmptyRecords>
    );
  return (
    <OperationForm<EggSalesRequest>
      label="Record payment"
      onSaved={() => setSaleId(selectedSale ?? '')}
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
      {selectedSale && sale ? (
        <>
          <p className="col-span-full font-medium">{sale.name}</p>
          <input name="sale" type="hidden" value={sale.id} />
        </>
      ) : (
        <Choose
          name="sale"
          label="Open sale"
          choices={sales}
          selected={saleId}
          onSelect={setSaleId}
        />
      )}
      {sale && (
        <p className="col-span-full rounded-md bg-muted p-3 text-sm">
          Outstanding <strong>₹{sale.outstanding}</strong>
        </p>
      )}
      <DateField name="paidOn" label="Payment date" today={today} />
      <DecimalField name="amount" label="Payment amount (₹)" cents />
    </OperationForm>
  );
}

export function PlasticTrayForm({
  customers,
  canAdjust,
  today,
  selectedCustomer,
  balances,
}: {
  customers: Choice[];
  canAdjust: boolean;
  today: string;
  selectedCustomer?: string;
  balances?: { customer_id: string; outstanding: string }[];
}) {
  const [customerId, setCustomerId] = useState(selectedCustomer ?? '');
  const balance = balances?.find((row) => row.customer_id === customerId);
  if (!customers.length)
    return (
      <EmptyRecords>Add a customer before posting tray activity.</EmptyRecords>
    );
  const kinds = [
    { id: 'good', name: 'Good return' },
    { id: 'damaged', name: 'Damaged return' },
  ];
  if (canAdjust)
    kinds.push({ id: 'adjustment', name: 'Reduce outstanding trays' });
  return (
    <OperationForm<EggSalesRequest>
      label="Record plastic tray activity"
      onSaved={() => setCustomerId(selectedCustomer ?? '')}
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
      <Choose
        name="customer"
        label="Tray customer"
        choices={customers}
        selected={customerId}
        onSelect={setCustomerId}
      />
      {balance && (
        <p className="col-span-full text-sm">
          {balance.outstanding} plastic trays outstanding.
        </p>
      )}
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
      <EmptyRecords>
        Add a supplier before posting a paper tray purchase.
      </EmptyRecords>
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
