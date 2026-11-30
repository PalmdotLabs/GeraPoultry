'use client';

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
      <label className="field">
        Category name <input name="name" required maxLength={120} />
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
      <div className="field">
        <label htmlFor="expense-category">Category</label>
        <select
          id="expense-category"
          name="categoryId"
          required
          defaultValue=""
        >
          <option value="">Choose a category</option>
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <label className="field">
        Amount (₹)
        <input
          name="amount"
          inputMode="decimal"
          pattern="[0-9]+(\.[0-9]+)?"
          maxLength={40}
          required
        />
      </label>
      <label className="field">
        Expense date <input name="date" type="date" required />
      </label>
      <label className="field">
        Payment method <input name="paymentMethod" required maxLength={120} />
      </label>
      <label className="field">
        Remarks (optional) <input name="remarks" maxLength={500} />
      </label>
    </OperationForm>
  );
}
