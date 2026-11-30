import { NextResponse } from 'next/server';
import { calculateHenDayProductionRate } from '@poultry/domain';
import { henDayQuerySchema, henDayReportSchema } from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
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
    const { session, supabase } = await requireAdministrativeAccess(
      request,
      'flocks.read',
      { requestId },
    );
    if (!session.permissions.includes('eggs.collection.read')) {
      throw new AdministrativeHttpError(
        403,
        'FORBIDDEN',
        'Egg collection read access is required.',
      );
    }

    const flockId = parseUuid((await context.params).id);
    const search = new URL(request.url).searchParams;
    const count = search.get('liveLayingHens');
    const input = henDayQuerySchema.safeParse({
      shedId: search.get('shedId'),
      date: search.get('date'),
      liveLayingHens:
        count === null ? undefined : /^\d+$/.test(count) ? Number(count) : NaN,
    });
    if (!input.success) {
      throw new AdministrativeHttpError(
        400,
        'VALIDATION_ERROR',
        'Select a shed and valid date. If provided, the live laying-hen count must be a non-negative whole number.',
      );
    }
    const { shedId, date, liveLayingHens } = input.data;
    const { data, error } = await supabase
      .rpc('get_hen_day_tally', {
        p_flock_id: flockId,
        p_shed_id: shedId,
        p_collection_date: date,
      })
      .maybeSingle();
    if (error) throw mapRpcError(error);
    if (!data)
      throw new AdministrativeHttpError(
        404,
        'NOT_FOUND',
        'Flock placement not found.',
      );

    const eggsLaid = data.eggs_laid;
    const ratePercent =
      eggsLaid !== null && liveLayingHens !== undefined
        ? calculateHenDayProductionRate(eggsLaid, liveLayingHens)
        : null;
    const report = henDayReportSchema.parse({
      flockId,
      shedId,
      date,
      eggsLaid,
      collectionCount: data.collection_count,
      liveLayingHens: liveLayingHens ?? null,
      ratePercent,
    });
    return NextResponse.json(
      { data: report },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
