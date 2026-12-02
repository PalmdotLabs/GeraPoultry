'use client';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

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
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Category name <Input name="name" required maxLength={120} />
      </label>
    </OperationForm>
  );
}

export function ExpenseForm({
  categories,
}: {
  categories: { id: string; name: string }[];
}) {
  if (!categories.length)
    return <p>Set up an expense category before recording an expense.</p>;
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
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="expense-category">Category</Label>
        <NativeSelect
          id="expense-category"
          name="categoryId"
          required
          defaultValue=""
        >
          <NativeSelectOption value="">Choose a category</NativeSelectOption>
          {categories.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Amount (₹)
        <Input
          name="amount"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Expense date <Input name="date" type="date" required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Payment method <Input name="paymentMethod" required maxLength={120} />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Remarks (optional) <Input name="remarks" maxLength={500} />
      </label>
    </OperationForm>
  );
}
