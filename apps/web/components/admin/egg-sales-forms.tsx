'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { EggQuantity, SaleTerms, StockChange } from './trade-fields';
import { calculate } from '@/lib/operations';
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
  recent,
  grades,
  today,
  canManage,
}: {
  customers: Choice[];
  grades: (Choice & { available: string; gradeName: string })[];
  recent: {
    customer_name: string;
    grade_name: string;
    unit_price: string | null;
    sold_on: string;
  }[];
  today: string;
  canManage?: boolean;
}) {
  const [customer, setCustomer] = useState('');
  const [grade, setGrade] = useState('');
  const [eggs, setEggs] = useState(0);
  const [price, setPrice] = useState('');
  const available = grades.find((g) => g.id === grade)?.available;
  const previous = recent.find(
    (row) =>
      row.customer_name === customers.find((c) => c.id === customer)?.name &&
      row.grade_name === grades.find((g) => g.id === grade)?.gradeName,
  );
  const amount = calculate(String(eggs), price, 'price');
  if (!grades.length || (!customers.length && !canManage))
    return (
      <EmptyRecords>
        Add a customer and an egg grade before recording a sale.
      </EmptyRecords>
    );
  return (
    <OperationForm<EggSalesRequest>
      label="Record egg sale"
      disabled={
        eggs <= 0 ||
        !Number.isSafeInteger(eggs) ||
        (available != null && BigInt(eggs) > BigInt(available))
      }
      onSaved={() => {
        setCustomer('');
        setGrade('');
        setEggs(0);
        setPrice('');
      }}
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
        selected={customer}
        onSelect={(id) => {
          setCustomer(id);
          setPrice('');
        }}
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
        name="grade"
        label="Grade"
        choices={grades}
        selected={grade}
        onSelect={(v) => {
          setGrade(v);
          setPrice('');
        }}
      />
      <SaleTerms today={today} />
      <EggQuantity label="Egg quantity" onCount={setEggs} />
      <FormFieldLabel>
        Agreed price per egg (₹)
        <Input
          name="unitPrice"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </FormFieldLabel>
      {previous?.unit_price && (
        <button
          type="button"
          className="text-left text-sm text-primary underline"
          onClick={() => setPrice(previous.unit_price ?? '')}
        >
          Use previous price · ₹{previous.unit_price} per egg for this customer
          and grade on {previous.sold_on}
        </button>
      )}
      {amount && (
        <output className="text-lg font-semibold self-center">
          Sale total · ₹{amount}
        </output>
      )}
      <StockChange
        balance={available}
        label="Sellable after sale"
        quantity={String(eggs)}
        unit="eggs"
      />
      <p className="col-span-full text-sm">
        Enter actual packaging separately. Dispatch counts do not change the
        number of eggs sold.
      </p>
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
    </OperationForm>
  );
}

export function SalePaymentForm({
  sales,
  today,
  selectedSale,
}: {
  sales: (Choice & {
    outstanding: string;
    paid: string;
    total: string;
    due: string;
  })[];
  selectedSale?: string;
  today: string;
}) {
  const [amount, setAmount] = useState('');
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
      disabled={
        !!sale &&
        calculate(sale.outstanding, amount, 'subtract')?.startsWith('-')
      }
      onSaved={() => {
        setSaleId(selectedSale ?? '');
        setAmount('');
      }}
      schema={schema}
      submit={submit}
      makeRequest={(f, submissionId) => ({
        action: 'payment',
        submissionId,
        saleId: String(f.get('sale')),
        paidOn: String(f.get('paidOn')),
        remarks: String(f.get('remarks') ?? '').trim() || undefined,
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
          Sale ₹{sale.total} · Paid ₹{sale.paid} · Due {sale.due} · Outstanding{' '}
          <strong>₹{sale.outstanding}</strong>
        </p>
      )}
      <DateField name="paidOn" label="Payment date" today={today} />
      <DecimalField
        name="amount"
        label="Payment amount (₹)"
        cents
        onAmount={setAmount}
      />
      <label className="col-span-full grid gap-1 text-sm font-medium">
        Remarks (optional)
        <textarea
          className="rounded-md border bg-background p-2"
          rows={2}
          name="remarks"
          maxLength={500}
          placeholder="Payment reference or note"
        />
      </label>
      {sale && amount && (
        <StockChange
          label="Balance after receipt"
          balance={sale.outstanding}
          quantity={amount}
          unit="INR"
        />
      )}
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
  const [returned, setReturned] = useState('');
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
      disabled={!!balance && Number(returned) > Number(balance.outstanding)}
      onSaved={() => {
        setCustomerId(selectedCustomer ?? '');
        setReturned('');
      }}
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
      <FormFieldLabel>
        Plastic tray quantity
        <Input
          name="quantity"
          type="number"
          required
          min={1}
          max={balance?.outstanding}
          onChange={(e) => setReturned(e.target.value)}
        />
      </FormFieldLabel>
      <StockChange
        label="Outstanding after activity"
        balance={balance?.outstanding}
        quantity={returned}
        unit="trays"
      />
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
