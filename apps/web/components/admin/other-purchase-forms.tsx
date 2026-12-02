'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';

import {
  otherPurchasesRequestSchema,
  type OtherPurchasesRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import {
  Choose,
  DateField,
  DecimalField,
  type Choice,
} from './operation-fields';
import { OperationForm } from './operation-form';

const schema = otherPurchasesRequestSchema;
const submit = adminApi.recordOtherPurchase;

export function PurchaseDetailsFields({
  suppliers,
  today,
}: {
  suppliers: Choice[];
  today?: string;
}) {
  return (
    <>
      <Choose name="purchaseSupplier" label="Supplier" choices={suppliers} />
      <DateField name="purchaseDate" label="Purchase date" today={today} />
      <DecimalField name="purchaseCost" label="Total purchase cost (₹)" />
    </>
  );
}

export function purchaseDetails(fields: FormData) {
  return {
    supplierId: String(fields.get('purchaseSupplier')),
    purchasedOn: String(fields.get('purchaseDate')),
    purchaseCost: String(fields.get('purchaseCost')),
  };
}

export function MedicineSetupForm() {
  return (
    <OperationForm<OtherPurchasesRequest>
      label="Add medicine"
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'medicine',
        name: String(fields.get('name')),
      })}
    >
      <FormFieldLabel>
        Medicine name
        <Input name="name" maxLength={120} required />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function MedicinePurchaseForm({
  medicines,
  vaccines,
  suppliers,
  today,
}: {
  medicines: Choice[];
  vaccines: Choice[];
  suppliers: Choice[];
  today: string;
}) {
  const items = [
    ...medicines.map(({ id, name }) => ({
      id: `medicine:${id}`,
      name: `${name} · Medicine`,
    })),
    ...vaccines.map(({ id, name }) => ({
      id: `vaccine:${id}`,
      name: `${name} · Vaccine`,
    })),
  ];
  if (!items.length || !suppliers.length)
    return (
      <EmptyRecords>
        Set up a medicine or vaccine and a supplier before recording a purchase.
      </EmptyRecords>
    );

  return (
    <OperationForm<OtherPurchasesRequest>
      label="Record medicine or vaccine purchase"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => {
        const [type, itemId] = String(fields.get('item')).split(':');
        const quantity = String(fields.get('quantity')).trim();
        return {
          action: 'medicinePurchase',
          itemType: type === 'vaccine' ? 'vaccine' : 'medicine',
          itemId,
          submissionId,
          ...purchaseDetails(fields),
          quantity: quantity || undefined,
        };
      }}
    >
      <Choose name="item" label="Medicine or vaccine" choices={items} />
      <PurchaseDetailsFields suppliers={suppliers} today={today} />
      <FormFieldLabel>
        Quantity (optional)
        <Input
          name="quantity"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
        />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function LinkChickPurchaseForm({
  flocks,
  suppliers,
  today,
}: {
  flocks: Choice[];
  suppliers: Choice[];
  today: string;
}) {
  if (!suppliers.length)
    return (
      <EmptyRecords>
        Add a supplier before recording a chick purchase.
      </EmptyRecords>
    );
  if (!flocks.length)
    return (
      <EmptyRecords>No unlinked flock arrivals are available.</EmptyRecords>
    );
  return (
    <OperationForm<OtherPurchasesRequest>
      label="Link chick purchase"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'chickPurchase',
        flockId: String(fields.get('flock')),
        submissionId,
        ...purchaseDetails(fields),
      })}
    >
      <Choose name="flock" label="Flock arrival" choices={flocks} />
      <PurchaseDetailsFields suppliers={suppliers} today={today} />
    </OperationForm>
  );
}
