import { NextResponse } from 'next/server';
import {
  adminResponseHeaders,
  handleApiError,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';
import { listCollectionFlocks } from '@/lib/server/collection-flocks';

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'flocks.read',
      { requestId },
    );
    const data = await listCollectionFlocks(supabase);
    return NextResponse.json({ data }, { headers: adminResponseHeaders });
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
