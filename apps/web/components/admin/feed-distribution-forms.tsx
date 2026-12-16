'use client';
import { SaleTerms, StockChange } from './trade-fields';
import { calculate } from '@/lib/operations';
import { useState } from 'react';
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
import { ChoiceWithSetup } from './choice-with-setup';
import { CustomerForm } from './egg-sales-forms';

const schema = feedDistributionRequestSchema;
const submit = adminApi.recordFeedDistribution;

export function FeedShedMovementForm({
  formulas,
  sheds,
  today,
  fixedShed,
  selectedDirection,
  selectedFormula,
  selectedShed,
  millBalances,
  shedTotals,
}: {
  formulas: Choice[];
  sheds: Choice[];
  today: string;
  fixedShed?: Choice;
  selectedDirection?: 'transfer' | 'return';
  selectedFormula?: string;
  selectedShed?: string;
  millBalances?: { id: string | null; quantity_kg: string | null }[];
  shedTotals?: {
    shed_id: string | null;
    formula_id: string | null;
    net_transferred_kg: string | null;
  }[];
}) {
  const [kg, setKg] = useState('');
  const [direction, setDirection] = useState<string>(selectedDirection ?? '');
  const [formula, setFormula] = useState(selectedFormula ?? '');
  const [shed, setShed] = useState(fixedShed?.id ?? selectedShed ?? '');
  const millBalance = millBalances?.find(
    (row) => row.id === formula,
  )?.quantity_kg;
  const shedTotal =
    shedTotals?.find(
      (row) => row.formula_id === formula && row.shed_id === shed,
    )?.net_transferred_kg ?? (shedTotals && formula && shed ? '0' : undefined);
  if (!formulas.length || !sheds.length)
    return (
      <EmptyRecords>
        Set up a feed formula and a shed before moving feed.
      </EmptyRecords>
    );
  return (
    <OperationForm<FeedDistributionRequest>
      label="Record feed movement"
      disabled={calculate(
        (direction === 'return' ? shedTotal : millBalance) ?? '',
        kg,
        'subtract',
      )?.startsWith('-')}
      onSaved={() => {
        setKg('');
        setDirection(selectedDirection ?? '');
        setFormula(selectedFormula ?? '');
        setShed(fixedShed?.id ?? selectedShed ?? '');
      }}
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
        selected={direction}
        onSelect={setDirection}
        choices={[
          { id: 'transfer', name: 'Transfer to shed' },
          { id: 'return', name: 'Return unused feed to mill' },
        ]}
      />
      <Choose
        name="formula"
        label="Feed formula"
        choices={formulas}
        selected={formula}
        onSelect={setFormula}
      />
      {fixedShed ? (
        <FormFieldLabel>
          Shed <Input value={fixedShed.name} readOnly />
        </FormFieldLabel>
      ) : (
        <Choose
          name="shed"
          label="Shed"
          choices={sheds}
          selected={shed}
          onSelect={setShed}
        />
      )}
      {direction === 'transfer' && millBalance != null && (
        <p className="col-span-full rounded-md bg-muted p-3 text-sm">
          <strong>{millBalance} kg</strong> available at the mill.
        </p>
      )}
      {direction === 'return' && shedTotal != null && (
        <p className="col-span-full rounded-md bg-muted p-3 text-sm">
          <strong>{shedTotal} kg</strong> net transferred to this shed. Enter
          only the unused feed being returned.
        </p>
      )}
      <DateField name="date" label="Movement date" today={today} />
      <DecimalField
        name="quantity"
        label="Movement weight (kg)"
        onAmount={setKg}
      />
      {direction && (
        <StockChange
          label="Mill after movement"
          balance={millBalance}
          quantity={kg}
          unit="kg"
          add={direction === 'return'}
        />
      )}
      {direction && shed && formula && (
        <StockChange
          label="Net issued to shed · assumed consumed unless returned"
          balance={shedTotal ?? (shedTotals ? '0' : null)}
          quantity={kg}
          unit="kg"
          add={direction === 'transfer'}
        />
      )}
    </OperationForm>
  );
}

export function FeedSaleForm({
  formulas,
  customers,
  today,
  canManage,
}: {
  formulas: (Choice & { available: string })[];
  customers: Choice[];
  today: string;
  canManage?: boolean;
}) {
  const [formula, setFormula] = useState('');
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const available = formulas.find((f) => f.id === formula)?.available;
  const amount = calculate(qty, price, 'price');
  if (!formulas.length || (!customers.length && !canManage))
    return (
      <EmptyRecords>
        Set up a feed formula and customer before recording a sale.
      </EmptyRecords>
    );
  return (
    <OperationForm<FeedDistributionRequest>
      label="Record feed sale"
      disabled={calculate(available ?? '', qty, 'subtract')?.startsWith('-')}
      onSaved={() => {
        setFormula('');
        setQty('');
        setPrice('');
      }}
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
      <Choose
        name="formula"
        label="Feed formula"
        choices={formulas}
        selected={formula}
        onSelect={setFormula}
      />
      <SaleTerms today={today} />
      <DecimalField
        name="quantity"
        label="Sale weight (kg)"
        onAmount={setQty}
      />
      <DecimalField name="price" label="Price per kg (₹)" onAmount={setPrice} />
      {amount && (
        <output className="text-lg font-semibold">
          Sale total · ₹{amount}
        </output>
      )}
      <StockChange
        label="Mill after sale"
        balance={available}
        quantity={qty}
        unit="kg"
      />
    </OperationForm>
  );
}
