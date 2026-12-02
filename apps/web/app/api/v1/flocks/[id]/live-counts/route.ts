import { readFlockLiveCounts } from '@/lib/server/flock-details';
import { NextResponse } from 'next/server';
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
    const flockId = parseUuid((await context.params).id);
    const result = await readFlockLiveCounts(supabase, flockId);
    return NextResponse.json(
      { data: result },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
