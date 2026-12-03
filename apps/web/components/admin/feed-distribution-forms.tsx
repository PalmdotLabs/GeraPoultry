'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';

import {
  feedDistributionRequestSchema,
  type FeedDistributionRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import {
  Choose,
  DateField,
  DecimalField,
  type Choice,
} from './operation-fields';
import { OperationForm } from './operation-form';

const schema = feedDistributionRequestSchema;
const submit = adminApi.recordFeedDistribution;

export function FeedShedMovementForm({
  formulas,
  sheds,
  today,
  fixedShed,
}: {
  formulas: Choice[];
  sheds: Choice[];
  today: string;
  fixedShed?: Choice;
}) {
  if (!formulas.length || !sheds.length)
    return (
      <EmptyRecords>
        Set up a feed formula and a shed before moving feed.
      </EmptyRecords>
    );
  return (
    <OperationForm<FeedDistributionRequest>
      label="Record feed movement"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'movement',
        submissionId,
        formulaId: String(fields.get('formula')),
        shedId: fixedShed?.id ?? String(fields.get('shed')),
        movedOn: String(fields.get('date')),
        direction: fields.get('direction') === 'return' ? 'return' : 'transfer',
        quantityKg: String(fields.get('quantity')),
      })}
    >
      <Choose
        name="direction"
        label="Movement"
        choices={[
          { id: 'transfer', name: 'Transfer to shed' },
          { id: 'return', name: 'Return unused feed to mill' },
        ]}
      />
      <Choose name="formula" label="Feed formula" choices={formulas} />
      {fixedShed ? (
        <FormFieldLabel>
          Shed <Input value={fixedShed.name} readOnly />
        </FormFieldLabel>
      ) : (
        <Choose name="shed" label="Shed" choices={sheds} />
      )}
      <DateField name="date" label="Movement date" today={today} />
      <DecimalField name="quantity" label="Movement weight (kg)" />
    </OperationForm>
  );
}

export function FeedSaleForm({
  formulas,
  customers,
  today,
}: {
  formulas: Choice[];
  customers: Choice[];
  today: string;
}) {
  if (!formulas.length || !customers.length)
    return (
      <EmptyRecords>
        Set up a feed formula and customer before recording a sale.
      </EmptyRecords>
    );
  return (
    <OperationForm<FeedDistributionRequest>
      label="Record feed sale"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'sale',
        submissionId,
        formulaId: String(fields.get('formula')),
        customerId: String(fields.get('customer')),
        soldOn: String(fields.get('soldOn')),
        dueOn: String(fields.get('dueOn')),
        terms: String(fields.get('terms')),
        quantityKg: String(fields.get('quantity')),
        unitPrice: String(fields.get('price')),
      })}
    >
      <Choose name="customer" label="Customer" choices={customers} />
      <Choose name="formula" label="Feed formula" choices={formulas} />
      <DateField name="soldOn" label="Sale date" today={today} />
      <DecimalField name="quantity" label="Sale weight (kg)" />
      <DecimalField name="price" label="Price per kg (₹)" />
      <FormFieldLabel>
        Payment terms
        <Input name="terms" required maxLength={120} />
      </FormFieldLabel>
      <DateField name="dueOn" label="Due date" />
    </OperationForm>
  );
}
