import { NextResponse } from 'next/server';
import {
  eggStockRequestSchema,
  type EggStockRequest,
} from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

const permissions = {
  settings: 'users.manage',
  purchase: 'purchases.create',
  storage: 'eggs.stock.move',
} satisfies Record<EggStockRequest['action'], string>;

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, eggStockRequestSchema);
    const { supabase } = await requireAdministrativeAccess(
      request,
      permissions[input.action],
      { requestId, mutation: true },
    );
    if (input.action === 'settings') {
      const { data, error } = await supabase.rpc('set_egg_stock_inclusion', {
        p_include_dirty: input.includeDirty,
        p_request_id: requestId,
      });
      if (error) throw mapRpcError(error);
      if (data === null)
        throw new Error('Stock setting did not return its new value.');
      return NextResponse.json(
        { data: { includeDirty: data } },
        { headers: adminResponseHeaders },
      );
    }
    const { data: id, error } =
      input.action === 'storage'
        ? await supabase.rpc('record_egg_storage_movement', {
            p_grade_id: input.gradeId,
            p_moved_on: input.movedOn,
            p_direction: input.direction,
            p_egg_count: input.eggCount,
            p_dirty_only: input.dirtyOnly,
            p_submission_id: input.submissionId,
            p_request_id: requestId,
          })
        : await supabase.rpc('record_egg_purchase', {
            p_grade_id: input.gradeId,
            p_source_name: input.sourceName,
            p_purchased_on: input.purchasedOn,
            p_egg_count: input.eggCount,
            p_purchase_cost: input.purchaseCost,
            p_submission_id: input.submissionId,
            p_request_id: requestId,
          });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Egg stock operation did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
