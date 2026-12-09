'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import {
  correctMedicinePurchaseCostRequestSchema,
  otherPurchasesRequestSchema,
  type CorrectMedicinePurchaseCostRequest,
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
import { ChoiceWithSetup } from './choice-with-setup';
import { SupplierForm } from './ingredient-purchase-forms';
import { AddVaccineForm } from './vaccination-settings-forms';

const schema = otherPurchasesRequestSchema;
const submit = adminApi.recordOtherPurchase;

export function PurchaseDetailsFields({
  suppliers,
  today,
  canManage,
}: {
  suppliers: Choice[];
  today?: string;
  canManage?: boolean;
}) {
  return (
    <>
      <ChoiceWithSetup
        name="purchaseSupplier"
        label="Supplier"
        choices={suppliers}
        setup={
          canManage
            ? {
                label: 'Add supplier',
                form: (onCreated) => <SupplierForm onCreated={onCreated} />,
              }
            : undefined
        }
      />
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

export function MedicineSetupForm({
  onCreated,
}: { onCreated?: (choice: Choice) => void } = {}) {
  return (
    <OperationForm<OtherPurchasesRequest, { id: string }>
      label="Add medicine"
      savedMessage={(_, input) =>
        input.action === 'medicine' ? `Added ${input.name}.` : 'Medicine added.'
      }
      onSaved={(record, input) => {
        if (input.action === 'medicine')
          onCreated?.({ id: record.id, name: input.name });
      }}
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'medicine',
        name: String(fields.get('name')),
      })}
    >
      <FormFieldLabel>
        Medicine name
        <Input name="name" maxLength={120} required data-initial-focus />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function MedicinePurchaseForm({
  medicines,
  vaccines,
  suppliers,
  today,
  canManage,
}: {
  medicines: Choice[];
  vaccines: Choice[];
  suppliers: Choice[];
  today: string;
  canManage?: boolean;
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
  if (!canManage && (!items.length || !suppliers.length))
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
      <ChoiceWithSetup
        name="item"
        label="Medicine or vaccine"
        choices={items}
        setup={
          canManage
            ? [
                {
                  label: 'Add medicine',
                  form: (onCreated) => (
                    <MedicineSetupForm
                      onCreated={(record) =>
                        onCreated({
                          id: `medicine:${record.id}`,
                          name: `${record.name} · Medicine`,
                        })
                      }
                    />
                  ),
                },
                {
                  label: 'Add vaccine',
                  form: (onCreated) => (
                    <AddVaccineForm
                      onCreated={(record) =>
                        onCreated({
                          id: `vaccine:${record.id}`,
                          name: `${record.name} · Vaccine`,
                        })
                      }
                    />
                  ),
                },
              ]
            : undefined
        }
      />
      <PurchaseDetailsFields
        suppliers={suppliers}
        today={today}
        canManage={canManage}
      />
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

export function MedicinePurchaseCostCorrectionForm({
  purchaseId,
  version,
  currentCost,
}: {
  purchaseId: string;
  version: number;
  currentCost: string;
}) {
  return (
    <OperationForm<CorrectMedicinePurchaseCostRequest>
      label="Save correction"
      schema={correctMedicinePurchaseCostRequestSchema}
      submit={adminApi.correctMedicinePurchaseCost}
      makeRequest={(fields, submissionId) => ({
        purchaseId,
        expectedVersion: version,
        purchaseCost: String(fields.get('purchaseCost')),
        reason: String(fields.get('reason')),
        submissionId,
      })}
    >
      <FormFieldLabel>
        Corrected purchase cost (₹)
        <Input
          name="purchaseCost"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          defaultValue={currentCost}
          required
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Reason for correction
        <Textarea name="reason" maxLength={500} required />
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
