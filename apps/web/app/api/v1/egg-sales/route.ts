import { NextResponse } from 'next/server';
import {
  eggSalesRequestSchema,
  type EggSalesRequest,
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

const permissions = {
  customer: 'users.manage',
  sale: 'eggs.sales.create',
  payment: 'payments.create',
  plasticTray: 'trays.create',
  paperPurchase: 'purchases.create',
} satisfies Record<EggSalesRequest['action'], string>;

function record(
  { supabase, requestId }: AdministrativeContext,
  input: EggSalesRequest,
) {
  const p_request_id = requestId;
  switch (input.action) {
    case 'customer':
      return supabase.rpc('create_customer', {
        p_name: input.name,
        p_request_id,
      });
    case 'sale': {
      const plastic =
        'plasticTrayCount' in input
          ? input.plasticTrayCount
          : input.trayType === 'plastic'
            ? input.trayCount
            : 0;
      const paper =
        'paperTrayCount' in input
          ? input.paperTrayCount
          : input.trayType === 'paper'
            ? input.trayCount
            : 0;
      if (plastic + paper !== Math.floor(input.eggCount / 30))
        throw new AdministrativeHttpError(
          400,
          'VALIDATION_ERROR',
          'Plastic and paper counts must match the full trays.',
        );
      const args = {
        p_customer_id: input.customerId,
        p_grade_id: input.gradeId,
        p_sold_on: input.soldOn,
        p_due_on: input.dueOn,
        p_terms: input.terms,
        p_egg_count: input.eggCount,
        p_plastic_tray_count: plastic,
        p_paper_tray_count: paper,
        p_submission_id: input.submissionId,
        p_request_id,
      };
      return 'rates' in input
        ? supabase.rpc('record_egg_dispatch', { ...args, p_rates: input.rates })
        : supabase.rpc('record_egg_sale_with_trays', {
            ...args,
            p_unit_price: input.unitPrice,
          });
    }
    case 'payment':
      return supabase.rpc('save_receipt', {
        p_remarks: (input.remarks || null) as string,
        p_sale_id: input.saleId,
        p_paid_on: input.paidOn,
        p_amount: input.amount,
        p_submission_id: input.submissionId,
        p_request_id,
      });
    case 'plasticTray':
      return supabase.rpc('record_plastic_tray_activity', {
        p_customer_id: input.customerId,
        p_recorded_on: input.recordedOn,
        p_kind: input.kind,
        p_quantity: input.quantity,
        p_submission_id: input.submissionId,
        p_request_id,
      });
    case 'paperPurchase':
      return supabase.rpc('record_paper_tray_purchase', {
        p_supplier_id: input.supplierId,
        p_purchased_on: input.purchasedOn,
        p_quantity: input.quantity,
        p_cost: input.purchaseCost,
        p_submission_id: input.submissionId,
        p_request_id,
      });
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, eggSalesRequestSchema);
    const access = await requireAdministrativeAccess(
      request,
      permissions[input.action],
      { requestId, mutation: true },
    );
    const { data: id, error } = await record(access, input);
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Egg sale operation did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
