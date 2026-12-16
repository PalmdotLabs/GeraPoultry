'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import {
  correctExpenseAmountRequestSchema,
  expenseRequestSchema,
  type CorrectExpenseAmountRequest,
  type ExpenseRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';
import { ChoiceWithSetup } from './choice-with-setup';
import type { Choice } from './operation-fields';

const schema = expenseRequestSchema;
const submit = adminApi.recordExpense;

export function ExpenseCategoryForm({
  onCreated,
}: { onCreated?: (choice: Choice) => void } = {}) {
  return (
    <OperationForm<ExpenseRequest, { id: string }>
      label="Add category"
      onSaved={(record, input) => {
        if (input.action === 'category')
          onCreated?.({ id: record.id, name: input.name });
      }}
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'category',
        name: String(fields.get('name')),
      })}
    >
      <FormFieldLabel>
        Category name{' '}
        <Input name="name" required maxLength={120} data-initial-focus />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function ExpenseAmountCorrectionForm({
  expenseId,
  version,
  currentAmount,
}: {
  expenseId: string;
  version: number;
  currentAmount: string;
}) {
  return (
    <OperationForm<CorrectExpenseAmountRequest>
      label="Save correction"
      schema={correctExpenseAmountRequestSchema}
      submit={adminApi.correctExpenseAmount}
      makeRequest={(fields, submissionId) => ({
        expenseId,
        expectedVersion: version,
        amount: String(fields.get('amount')),
        reason: String(fields.get('reason')),
        submissionId,
      })}
    >
      <FormFieldLabel>
        Corrected amount (₹)
        <Input
          name="amount"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          defaultValue={currentAmount}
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

export function ExpenseForm({
  categories,
  date,
  canManage,
}: {
  categories: { id: string; name: string }[];
  date?: string;
  canManage?: boolean;
}) {
  if (!categories.length && !canManage)
    return (
      <EmptyRecords>
        Ask your workspace administrator to add an expense category before
        recording an expense.
      </EmptyRecords>
    );
  return (
    <OperationForm<ExpenseRequest>
      label="Record expense"
      schema={schema}
      submit={submit}
      makeRequest={(fields, submissionId) => ({
        action: 'expense',
        submissionId,
        categoryId: String(fields.get('categoryId')),
        amount: String(fields.get('amount')),
        expenseDate: String(fields.get('date')),
        paymentMethod: String(fields.get('paymentMethod')),
        remarks: String(fields.get('remarks')),
      })}
    >
      <ChoiceWithSetup
        name="categoryId"
        label="Category"
        choices={categories}
        setup={
          canManage
            ? {
                label: 'Add category',
                form: (onCreated) => (
                  <ExpenseCategoryForm onCreated={onCreated} />
                ),
              }
            : undefined
        }
      />
      <FormFieldLabel>
        Amount (₹)
        <Input
          name="amount"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </FormFieldLabel>
      <FormField>
        <DatePicker
          label="Expense date"
          name="date"
          defaultValue={date}
          required
        />
      </FormField>
      <FormFieldLabel>
        Payment method{' '}
        <Input
          name="paymentMethod"
          required
          maxLength={120}
          list="payment-types"
        />
        <datalist id="payment-types">
          {['Cash', 'UPI', 'Bank transfer', 'Card', 'Cheque'].map((method) => (
            <option key={method} value={method} />
          ))}
        </datalist>
      </FormFieldLabel>
      <FormFieldLabel>
        Remarks (optional) <Input name="remarks" maxLength={500} />
      </FormFieldLabel>
    </OperationForm>
  );
}
