import { NextResponse } from 'next/server';
import {
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseUuid,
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
    const { searchParams } = new URL(request.url);
    const { data, error } = await supabase.rpc('get_feed_return_availability', {
      p_formula_id: parseUuid(searchParams.get('formulaId') ?? '', 'formulaId'),
      p_shed_id: parseUuid(searchParams.get('shedId') ?? '', 'shedId'),
    });
    if (error) throw mapRpcError(error);
    if (data === null) throw new Error('Return availability was not returned.');
    return NextResponse.json(
      { data: { quantityKg: data } },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
