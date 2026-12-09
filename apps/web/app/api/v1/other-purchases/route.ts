import { NextResponse } from 'next/server';
import {
  correctMedicinePurchaseCostRequestSchema,
  otherPurchasesRequestSchema,
  type OtherPurchasesRequest,
} from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  requireAdministrativeAccess,
  type AdministrativeContext,
} from '@/lib/server/admin-api';

function record(
  { supabase, requestId }: AdministrativeContext,
  input: OtherPurchasesRequest,
) {
  if (input.action === 'medicine') {
    return supabase.rpc('create_medicine', {
      p_name: input.name,
      p_request_id: requestId,
    });
  }
  const details = {
    p_supplier_id: input.supplierId,
    p_purchased_on: input.purchasedOn,
    p_purchase_cost: input.purchaseCost,
    p_submission_id: input.submissionId,
    p_request_id: requestId,
  };
  return input.action === 'chickPurchase'
    ? supabase.rpc('record_chick_purchase', {
        ...details,
        p_flock_id: input.flockId,
      })
    : supabase.rpc('record_medicine_purchase', {
        ...details,
        p_item_id: input.itemId,
        p_item_type: input.itemType,
        p_quantity: input.quantity,
      });
}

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
        'Only a system administrator can correct medicine or vaccine purchases.',
      );
    }
    const input = await parseJsonBody(
      request,
      correctMedicinePurchaseCostRequestSchema,
    );
    const { data: id, error } = await supabase.rpc(
      'correct_medicine_purchase_cost',
      {
        p_purchase_id: input.purchaseId,
        p_expected_version: input.expectedVersion,
        p_purchase_cost: input.purchaseCost,
        p_reason: input.reason,
        p_submission_id: input.submissionId,
        p_request_id: requestId,
      },
    );
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Purchase correction did not return an ID.');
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
    const input = await parseJsonBody(request, otherPurchasesRequestSchema);
    const access = await requireAdministrativeAccess(
      request,
      input.action === 'medicine' ? 'users.manage' : 'purchases.create',
      { requestId, mutation: true },
    );
    const { data: id, error } = await record(access, input);
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Purchase operation did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
