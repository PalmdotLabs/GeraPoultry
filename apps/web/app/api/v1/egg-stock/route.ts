import { NextResponse } from 'next/server';
import { stockCounts } from '@/lib/operations';
import {
  eggInventorySchema,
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

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const view = new URL(request.url).searchParams.get('view') ?? 'stock';
    if (view !== 'stock' && view !== 'setup')
      throw new AdministrativeHttpError(
        400,
        'VALIDATION_ERROR',
        'Choose stock or setup.',
      );
    const { supabase } = await requireAdministrativeAccess(
      request,
      view === 'stock' ? 'eggs.stock.read' : 'eggs.stock.move',
      { requestId },
    );
    const [grades, locations, settings] = await Promise.all([
      supabase
        .from('egg_grades')
        .select('id,name', { count: 'exact' })
        .order('name')
        .order('id'),
      supabase
        .from('cold_storage_locations')
        .select('id,name,is_active', { count: 'exact' })
        .order('name')
        .order('id'),
      supabase.from('egg_stock_settings').select('include_dirty').single(),
    ]);
    if (grades.error) throw mapRpcError(grades.error);
    if (locations.error) throw mapRpcError(locations.error);
    if (settings.error) throw mapRpcError(settings.error);
    if (
      grades.count !== grades.data.length ||
      locations.count !== locations.data.length
    )
      throw new Error('Incomplete storage setup');
    // Parse the database's text direction and counts at the response boundary.
    let stock = null;
    if (view === 'stock') {
      const [balances, movements] = await Promise.all([
        supabase.rpc('get_egg_stock_by_location', {}, { count: 'exact' }),
        supabase
          .from('egg_storage_movements')
          .select(
            'id,location_id,grade_id,direction,moved_on,egg_count,farm_count,dirty_count',
          )
          .order('moved_on', { ascending: false })
          .order('id')
          .limit(50),
      ]);
      if (balances.error) throw mapRpcError(balances.error);
      if (movements.error) throw mapRpcError(movements.error);
      // An omitted row would look like an empty facility to the operator.
      if (balances.count !== balances.data.length)
        throw new Error('Incomplete stock balance');
      let farm = 0n,
        cold = 0n,
        available = 0n;
      const rows = balances.data.map((row) => {
        const { physical, sellable } = stockCounts(row);
        if (row.location_id) cold += physical;
        else {
          farm += physical;
          available += sellable;
        }
        return {
          gradeId: row.grade_id,
          locationId: row.location_id,
          good: row.farm_good_count,
          dirty: row.farm_dirty_count,
          purchased: row.purchased_count,
          physical: String(physical),
          counted: row.stock_count,
          sellable: row.location_id ? '0' : String(sellable),
        };
      });
      stock = {
        totals: {
          farm: String(farm),
          cold: String(cold),
          sellable: String(available),
        },
        balances: rows,
        recent: movements.data.map((row) => ({
          id: row.id,
          locationId: row.location_id,
          gradeId: row.grade_id,
          direction: row.direction,
          movedOn: row.moved_on,
          eggs: row.egg_count,
          farm: row.farm_count,
          dirty: row.dirty_count,
        })),
      };
    }
    const data = eggInventorySchema.parse({
      grades: grades.data,
      locations: locations.data.map(({ id, name, is_active }) => ({
        id,
        name,
        active: is_active,
      })),
      includeDirty: settings.data.include_dirty,
      stock,
    });
    return NextResponse.json({ data }, { headers: adminResponseHeaders });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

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
