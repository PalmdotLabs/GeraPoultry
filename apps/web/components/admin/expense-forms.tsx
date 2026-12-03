'use client';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';

import { expenseRequestSchema, type ExpenseRequest } from '@poultry/validation';
import { adminApi } from './admin-api';
import { OperationForm } from './operation-form';

const schema = expenseRequestSchema;
const submit = adminApi.recordExpense;

export function ExpenseCategoryForm() {
  return (
    <OperationForm<ExpenseRequest>
      label="Add category"
      schema={schema}
      submit={submit}
      makeRequest={(fields) => ({
        action: 'category',
        name: String(fields.get('name')),
      })}
    >
      <FormFieldLabel>
        Category name <Input name="name" required maxLength={120} />
      </FormFieldLabel>
    </OperationForm>
  );
}

export function ExpenseForm({
  categories,
  date,
}: {
  categories: { id: string; name: string }[];
  date?: string;
}) {
  if (!categories.length)
    return (
      <EmptyRecords>
        Set up an expense category before recording an expense.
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
      <FormField>
        <Label htmlFor="expense-category">Category</Label>
        <FormSelect
          id="expense-category"
          name="categoryId"
          required
          defaultValue=""
          placeholder="Choose a category"
        >
          {categories.map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </FormSelect>
      </FormField>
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
        Payment method <Input name="paymentMethod" required maxLength={120} />
      </FormFieldLabel>
      <FormFieldLabel>
        Remarks (optional) <Input name="remarks" maxLength={500} />
      </FormFieldLabel>
    </OperationForm>
  );
}
