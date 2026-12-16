import { NextResponse } from 'next/server';
import { adminChangeSchema } from '@poultry/validation';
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
    const { supabase, session } = await requireAdministrativeAccess(
      request,
      'admin.access',
      { mutation: true, requestId },
    );
    if (!session.roles.some((r) => r.code === 'admin'))
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Only a system administrator can change submitted records.',
      );
    const input = await parseJsonBody(request, adminChangeSchema);
    const { data, error } =
      input.action === 'posting'
        ? await supabase.rpc('change_posting', {
            p_id: input.id,
            p_kind: input.kind,
            p_token: input.token,
            p_fields: input.fields,
            p_reason: input.reason,
            p_request: input.submissionId,
          })
        : await supabase.rpc('save_laying_count', {
            p_flock: input.flock,
            p_shed: input.shed,
            p_date: input.date,
            p_revision: input.revision,
            // Supabase generates non-null argument types even for SQL functions accepting null.
            p_hens: input.hens as number,
            p_reason: input.reason,
            p_request: requestId,
          });
    if (error) {
      if (['P0409', 'P0410', 'P0404'].includes(error.code))
        throw new AdministrativeHttpError(409, 'CONFLICT', error.message);
      if (error.code === '22023')
        throw new AdministrativeHttpError(
          400,
          'VALIDATION_ERROR',
          error.message,
        );
      if (error.code.startsWith('22') || error.code.startsWith('23'))
        throw new AdministrativeHttpError(
          400,
          'VALIDATION_ERROR',
          'Check the dates, quantities and amounts. Nothing was changed.',
        );
      throw mapRpcError(error);
    }
    return NextResponse.json({ data }, { headers: adminResponseHeaders });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}
