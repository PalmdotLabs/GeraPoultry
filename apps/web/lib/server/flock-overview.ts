import 'server-only';

import type { AuthenticatedSession } from './session-context';
import { AdministrativeHttpError, mapRpcError } from './admin-api';
import { listPageSize } from './farm-lists';
import { toFlockOverview, type FlockView } from '../flock-overview';

const overviewColumns =
  'id,batchCode:batch_code,breedId:breed_id,arrivalDate:arrival_date,ageAtArrival:age_at_arrival,ageUnit:age_unit,birdsHoused:birds_housed,live:flock_placements(),placements:flock_placements(shedId:shed_id,liveBirdCount:live_bird_count),stages:flock_stages(id,stage,recorded_at)';

function overviewRange(page: number, perPage: number) {
  const start = (page - 1) * perPage;
  const end = start + perPage - 1;
  if (!Number.isSafeInteger(end)) {
    throw new AdministrativeHttpError(
      400,
      'VALIDATION_ERROR',
      'The page is out of range.',
    );
  }
  return { start, end };
}

export async function readFlockOverview(
  supabase: AuthenticatedSession['supabase'],
  {
    page,
    view,
    today,
    arrivals,
    perPage = listPageSize,
  }: {
    page: number;
    view: FlockView;
    today: string;
    arrivals?: { from: string; to: string };
    perPage?: number;
  },
) {
  const { start, end } = overviewRange(page, perPage);
  const query = supabase
    .from('flocks')
    .select(overviewColumns, { count: 'exact' });

  if (arrivals)
    query.gte('arrival_date', arrivals.from).lte('arrival_date', arrivals.to);
  if (view === 'upcoming') {
    query.gt('arrival_date', today);
  } else {
    query.lte('arrival_date', today).gt('live.live_bird_count', 0);
    if (view === 'current') query.not('live', 'is', null);
    else query.is('live', null);
  }

  const { data, count, error } = await query
    .order('arrival_date', { ascending: view === 'upcoming' })
    .order('id')
    .order('shed_id', { referencedTable: 'placements' })
    .order('recorded_at', {
      referencedTable: 'stages',
      ascending: false,
    })
    .order('id', { referencedTable: 'stages', ascending: false })
    .limit(1, { referencedTable: 'stages' })
    .range(start, end);

  if (error?.code === 'PGRST103') {
    const countQuery = supabase
      .from('flocks')
      .select('id,live:flock_placements()', { count: 'exact', head: true });
    if (arrivals)
      countQuery
        .gte('arrival_date', arrivals.from)
        .lte('arrival_date', arrivals.to);
    if (view === 'upcoming') {
      countQuery.gt('arrival_date', today);
    } else {
      countQuery.lte('arrival_date', today).gt('live.live_bird_count', 0);
      if (view === 'current') countQuery.not('live', 'is', null);
      else countQuery.is('live', null);
    }
    const remaining = await countQuery;
    if (remaining.error) throw mapRpcError(remaining.error);
    return {
      flocks: [],
      page,
      perPage,
      total: remaining.count ?? 0,
    };
  }
  if (error) throw mapRpcError(error);
  if (count === null) throw new Error('The flock count is unavailable.');

  return {
    flocks: toFlockOverview(data ?? []),
    page,
    perPage,
    total: count,
  };
}
