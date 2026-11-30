import { NextResponse } from 'next/server';
import { feedFormulaRequestSchema } from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  requireAdministrativeAccess,
} from '@/lib/server/admin-api';

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'feed.formulas.manage',
      { requestId, mutation: true },
    );
    const input = await parseJsonBody(request, feedFormulaRequestSchema);
    const { data: id, error } = await supabase.rpc(
      'record_feed_formula_version',
      {
        p_name: input.name,
        p_basis_kg: input.basisKg,
        p_composition: input.composition,
        p_submission_id: input.submissionId,
        p_request_id: requestId,
      },
    );
    if (error?.code === 'P0409')
      throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
    if (error?.code === '22023')
      throw new AdministrativeHttpError(400, 'VALIDATION_ERROR', error.message);
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Feed formula did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
