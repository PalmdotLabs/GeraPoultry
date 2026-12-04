import { NextResponse } from 'next/server';
import { feedDistributionRequestSchema } from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  parsePagination,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'feed.distribution.create',
      { requestId },
    );
    const { page, perPage } = parsePagination(request);
    const from = (page - 1) * perPage;
    const to = from + perPage - 1;
    const [formulas, sheds, stock] = await Promise.all([
      supabase
        .from('feed_formulas')
        .select('id,name')
        .order('name')
        .order('id')
        .range(from, to),
      supabase
        .from('sheds')
        .select('id,name')
        .order('name')
        .order('id')
        .range(from, to),
      supabase
        .from('finished_feed_stock')
        .select('id,quantity_kg')
        .order('id')
        .range(from, to),
    ]);
    for (const result of [formulas, sheds, stock]) {
      if (result.error && result.error.code !== 'PGRST103') throw result.error;
    }
    return NextResponse.json(
      {
        data: {
          formulas: formulas.data ?? [],
          sheds: sheds.data ?? [],
          millStock: (stock.data ?? []).map(({ id, quantity_kg }) => ({
            id,
            quantityKg: quantity_kg,
          })),
        },
      },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, feedDistributionRequestSchema);
    const { supabase } = await requireAdministrativeAccess(
      request,
      input.action === 'movement'
        ? 'feed.distribution.create'
        : 'feed.sales.create',
      { requestId, mutation: true },
    );
    const { data: id, error } =
      input.action === 'movement'
        ? await supabase.rpc('record_feed_shed_movement', {
            p_formula_id: input.formulaId,
            p_shed_id: input.shedId,
            p_moved_on: input.movedOn,
            p_direction: input.direction,
            p_quantity_kg: input.quantityKg,
            p_submission_id: input.submissionId,
            p_request_id: requestId,
          })
        : await supabase.rpc('record_feed_sale', {
            p_formula_id: input.formulaId,
            p_customer_id: input.customerId,
            p_sold_on: input.soldOn,
            p_due_on: input.dueOn,
            p_terms: input.terms,
            p_quantity_kg: input.quantityKg,
            p_unit_price: input.unitPrice,
            p_submission_id: input.submissionId,
            p_request_id: requestId,
          });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Feed distribution did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
