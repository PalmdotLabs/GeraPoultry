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
  'create-storage-location': 'farm.setup.read',
  'update-storage-location': 'farm.setup.read',
  settings: 'users.manage',
  purchase: 'purchases.create',
  storage: 'eggs.stock.move',
} satisfies Record<EggStockRequest['action'], string>;

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, eggStockRequestSchema);
    const { session, supabase } = await requireAdministrativeAccess(
      request,
      permissions[input.action],
      { requestId, mutation: true },
    );
    if (
      input.action === 'create-storage-location' ||
      input.action === 'update-storage-location'
    ) {
      if (!session.roles.some(({ code }) => code === 'admin'))
        throw new AdministrativeHttpError(
          403,
          'FORBIDDEN',
          'Only administrators can manage cold storage locations.',
        );
      const locations = supabase.from('cold_storage_locations');
      const create = input.action === 'create-storage-location';
      const { data, error } = await (
        create
          ? locations.insert({ name: input.name })
          : locations
              .update({ name: input.name, is_active: input.isActive })
              .eq('id', input.locationId)
      )
        .select('id')
        .maybeSingle();
      if (error?.code === '23505')
        throw new AdministrativeHttpError(
          409,
          'CONFLICT',
          'A cold storage location already uses that name.',
        );
      if (error) throw mapRpcError(error);
      if (!data)
        throw new AdministrativeHttpError(
          404,
          'NOT_FOUND',
          'Cold storage location not found.',
        );
      return NextResponse.json(
        { data },
        { status: create ? 201 : 200, headers: adminResponseHeaders },
      );
    }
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
            p_location_id: input.locationId,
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
