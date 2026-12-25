import { NextResponse } from 'next/server';
import {
  countCollectedEggs,
  recordEggCollectionRequestSchema,
} from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  parsePagination,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

import { listEggCollections } from '@/lib/server/farm-lists';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'eggs.collection.read',
      { requestId },
    );
    const { page, perPage } = parsePagination(request);
    const result = await listEggCollections(supabase, { page, perPage });
    return NextResponse.json(
      { data: result },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'eggs.collection.create',
      { requestId, mutation: true },
    );
    const input = await parseJsonBody(
      request,
      recordEggCollectionRequestSchema,
    );
    const { data: id, error } = await supabase.rpc('record_egg_collection', {
      p_collection_date: input.collectionDate,
      p_shed_id: input.shedId,
      p_shift: input.shift,
      p_grade_id: input.gradeId,
      p_good_egg_count: countCollectedEggs(input.good),
      p_cracked_egg_count: countCollectedEggs(input.cracked),
      p_dirty_egg_count: countCollectedEggs(input.dirty),
      p_submission_id: input.submissionId,
      p_request_id: requestId,
      ...(input.flockId ? { p_flock_id: input.flockId } : {}),
    });
    if (
      error?.code === '22023' &&
      error.message === 'Ineligible egg collection flock.'
    ) {
      const message =
        'This flock no longer qualifies. Choose a Layers flock with live birds in this shed or select Shed only.';
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', message, [
        { path: ['flockId'], message },
      ]);
    }
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Egg collection did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
