import { readFlockStages } from '@/lib/server/flock-details';
import { NextResponse } from 'next/server';
import { flockStagesResponseSchema } from '@poultry/validation';
import {
  adminResponseHeaders,
  handleApiError,
  parseUuid,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'flocks.read',
      { requestId },
    );
    const stages = await readFlockStages(
      supabase,
      parseUuid((await context.params).id),
      10,
    );
    return NextResponse.json(
      flockStagesResponseSchema.parse({
        data: {
          stages: stages.map(({ id, stage, recorded_at }) => ({
            id,
            stage,
            recordedAt: recorded_at,
          })),
        },
      }),
      { headers: adminResponseHeaders },
    );
  } catch (error) {
    return handleApiError(error, requestId);
  }
}
