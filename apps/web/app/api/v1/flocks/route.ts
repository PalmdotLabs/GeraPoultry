import { NextResponse } from 'next/server';
import { createFlockRequestSchema } from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  parsePagination,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

import { listFlocks } from '@/lib/server/farm-lists';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'flocks.read',
      { requestId },
    );
    const { page, perPage } = parsePagination(request);
    const result = await listFlocks(supabase, { page, perPage });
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
  const startedAt = performance.now();
  try {
    const { supabase, session } = await requireAdministrativeAccess(
      request,
      'flocks.create',
      { requestId, mutation: true },
    );
    const accessMs = performance.now() - startedAt;
    const input = await parseJsonBody(request, createFlockRequestSchema);
    if (input.purchase && !session.permissions.includes('purchases.create'))
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Purchase recording permission is required.',
      );
    if (
      input.initialStage &&
      !session.permissions.includes('flocks.stage.create')
    )
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Flock stage permission is required.',
      );
    const arrival = {
      p_batch_code: input.batchCode,
      p_breed_id: input.breedId,
      p_arrival_date: input.arrivalDate,
      p_age_at_arrival: input.ageAtArrival,
      p_age_unit: input.ageUnit,
      p_birds_housed: input.birdsHoused,
      p_placements: input.placements,
      p_submission_id: input.submissionId,
      p_request_id: requestId,
      p_initial_stage: input.initialStage,
    };
    const rpcStartedAt = performance.now();
    const { data: id, error } = input.purchase
      ? await supabase.rpc('register_flock_with_purchase', {
          ...arrival,
          p_supplier_id: input.purchase.supplierId,
          p_purchased_on: input.purchase.purchasedOn,
          p_purchase_cost: input.purchase.purchaseCost,
        })
      : await supabase.rpc('register_flock', arrival);
    if (
      error?.code === '23505' &&
      error.message.includes('flocks_batch_code_unique')
    ) {
      const message =
        'This batch ID is already in use. Enter a different batch ID.';
      throw new AdministrativeHttpError(409, 'CONFLICT', message, [
        { path: ['batchCode'], message },
      ]);
    }
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Flock registration did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      {
        status: 201,
        headers: {
          ...adminResponseHeaders,
          'Server-Timing': `access;dur=${accessMs.toFixed(1)}, registration;dur=${(performance.now() - rpcStartedAt).toFixed(1)}`,
        },
      },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
