import { NextResponse } from 'next/server';
import {
  correctExpenseAmountRequestSchema,
  expenseRequestSchema,
} from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export async function PATCH(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { session, supabase } = await requireAdministrativeAccess(
      request,
      'admin.access',
      { requestId, mutation: true },
    );
    if (!session.roles.some(({ code }) => code === 'admin')) {
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Only a system administrator can correct expenses.',
      );
    }
    const input = await parseJsonBody(
      request,
      correctExpenseAmountRequestSchema,
    );
    const { data: id, error } = await supabase.rpc('correct_expense_amount', {
      p_expense_id: input.expenseId,
      p_expected_version: input.expectedVersion,
      p_amount: input.amount,
      p_reason: input.reason,
      p_submission_id: input.submissionId,
      p_request_id: requestId,
    });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Expense correction did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, expenseRequestSchema);
    const { supabase } = await requireAdministrativeAccess(
      request,
      input.action === 'expense' ? 'expenses.create' : 'users.manage',
      { requestId, mutation: true },
    );
    const { data: id, error } =
      input.action === 'category'
        ? await supabase.rpc('create_expense_category', {
            p_name: input.name,
            p_request_id: requestId,
          })
        : await supabase.rpc('record_expense', {
            p_category_id: input.categoryId,
            p_amount: input.amount,
            p_expense_date: input.expenseDate,
            p_payment_method: input.paymentMethod,
            p_remarks: input.remarks,
            p_submission_id: input.submissionId,
            p_request_id: requestId,
          });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Expense operation did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
