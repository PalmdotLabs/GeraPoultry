import { NextResponse } from 'next/server';
import {
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parsePagination,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export const dynamic = 'force-dynamic';

// Purchase entry needs a name and an ID, never a supplier's purchase history.
export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'purchases.create',
      { requestId },
    );
    const { page, perPage } = parsePagination(request);
    const start = (page - 1) * perPage;
    const { data, error } = await supabase
      .from('suppliers')
      .select('id,name')
      .order('name')
      .order('id')
      .range(start, start + perPage - 1);
    if (error) throw mapRpcError(error);
    return NextResponse.json(
      { data: { records: data } },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
