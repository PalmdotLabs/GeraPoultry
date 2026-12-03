import { NextResponse } from 'next/server';
import {
  correctFlockMortalityRequestSchema,
  recordFlockMortalityRequestSchema,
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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
        'Only a system administrator can correct mortality.',
      );
    }
    const flockId = parseUuid((await context.params).id);
    const input = await parseJsonBody(
      request,
      correctFlockMortalityRequestSchema,
    );
    const { data: id, error } = await supabase.rpc('correct_flock_mortality', {
      p_flock_id: flockId,
      p_mortality_id: input.mortalityId,
      p_expected_version: input.expectedVersion,
      p_bird_count: input.birdCount,
      p_reason: input.reason,
      p_submission_id: input.submissionId,
      p_request_id: requestId,
    });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Mortality correction did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'flocks.mortality.create',
      { requestId, mutation: true },
    );
    const flockId = parseUuid((await context.params).id);
    const input = await parseJsonBody(
      request,
      recordFlockMortalityRequestSchema,
    );
    const { data: id, error } = await supabase.rpc('record_flock_mortality', {
      p_flock_id: flockId,
      p_shed_id: input.shedId,
      p_recorded_date: input.recordedDate,
      p_bird_count: input.birdCount,
      p_remarks: input.remarks ?? '',
      p_submission_id: input.submissionId,
      p_request_id: requestId,
    });
    if (error?.code === 'P0410') {
      throw new AdministrativeHttpError(
        409,
        'CONFLICT',
        'Mortality exceeds the current live bird count in this shed.',
      );
    }
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Mortality entry did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
