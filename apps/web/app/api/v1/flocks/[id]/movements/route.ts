import { NextResponse } from 'next/server';
import {
  flockMovementListSchema,
  recordFlockMovementRequestSchema,
} from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  parseUuid,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'flocks.read',
      { requestId },
    );
    const flockId = parseUuid((await context.params).id);
    const { data, error } = await supabase
      .from('flock_movements')
      .select(
        'id,sourceShedId:source_shed_id,destinationShedId:destination_shed_id,movementDate:movement_date,birdCount:bird_count',
      )
      .eq('flock_id', flockId)
      .order('movement_date', { ascending: false })
      .order('id')
      .limit(50);
    if (error) throw mapRpcError(error);
    const result = flockMovementListSchema.parse({ movements: data });
    return NextResponse.json(
      { data: result },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}

export async function POST(request: Request, context: Context) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'flocks.movement.create',
      { requestId, mutation: true },
    );
    const flockId = parseUuid((await context.params).id);
    const input = await parseJsonBody(
      request,
      recordFlockMovementRequestSchema,
    );
    const { data: id, error } = await supabase.rpc('record_flock_movement', {
      p_flock_id: flockId,
      p_source_shed_id: input.sourceShedId,
      p_destination_shed_id: input.destinationShedId,
      p_movement_date: input.movementDate,
      p_bird_count: input.birdCount,
      p_submission_id: input.submissionId,
      p_request_id: requestId,
    });
    if (error?.code === 'P0410') {
      throw new AdministrativeHttpError(
        409,
        'CONFLICT',
        'Movement exceeds the current live bird count in the source shed.',
      );
    }
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Flock movement did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
