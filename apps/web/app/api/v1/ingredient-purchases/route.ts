import { NextResponse } from 'next/server';
import { ingredientPurchaseRequestSchema } from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, ingredientPurchaseRequestSchema);
    const { supabase } = await requireAdministrativeAccess(
      request,
      input.action === 'purchase' ? 'purchases.create' : 'users.manage',
      { requestId, mutation: true },
    );
    const { data: id, error } =
      input.action === 'purchase'
        ? await supabase.rpc('receive_material', {
            p_ingredient_id: input.ingredientId,
            p_supplier_id: input.supplierId,
            p_purchased_on: input.purchasedOn,
            p_quantity_kg: input.quantityKg,
            // Generated RPC types omit nullable arguments.
            p_purchase_cost: (input.purchaseCost ?? null) as string,
            p_rate: (input.materialRate ?? null) as string,
            p_broker: (input.brokerage?.brokerId ?? null) as string,
            p_method: (input.brokerage?.method ?? null) as string,
            p_value: (input.brokerage?.value ?? null) as string,
            p_submission_id: input.submissionId,
            p_request_id: requestId,
          })
        : await supabase.rpc('save_ingredient_purchase_setup', {
            p_kind: input.action,
            p_name: input.name,
            p_low_stock_kg:
              input.action === 'ingredient' ? input.thresholdKg : undefined,
            p_request_id: requestId,
          });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id)
      throw new Error('Ingredient purchase operation did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
