import { NextResponse } from 'next/server';
import { feedProductionRequestSchema } from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  parsePagination,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'feed.production.create',
      { requestId },
    );
    const { page, perPage } = parsePagination(request);
    const { data, error } = await supabase
      .from('feed_formula_history')
      .select('id,name,version')
      .order('name')
      .order('version', { ascending: false })
      .order('id')
      .range((page - 1) * perPage, page * perPage - 1);
    if (error) throw error;
    return NextResponse.json(
      { data: { versions: data } },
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
      'feed.production.create',
      { requestId, mutation: true },
    );
    const input = await parseJsonBody(request, feedProductionRequestSchema);
    const { data: id, error } = await supabase.rpc('record_feed_batch', {
      p_formula_version_id: input.formulaVersionId,
      p_produced_on: input.producedOn,
      p_produced_kg: input.producedKg,
      p_submission_id: input.submissionId,
      p_request_id: requestId,
    });
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Feed production did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
