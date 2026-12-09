import 'server-only';

import {
  flockLiveCountsSchema,
  flockMovementListSchema,
} from '@poultry/validation';
import { AdministrativeHttpError, mapRpcError } from './admin-api';
import type { AuthenticatedSession } from './session-context';

export async function readFlockLiveCounts(
  supabase: AuthenticatedSession['supabase'],
  flockId: string,
) {
  const { data, error } = await supabase
    .from('flock_placements')
    .select(
      'shedId:shed_id,initialBirdCount:bird_count,liveBirdCount:live_bird_count',
    )
    .eq('flock_id', flockId)
    .order('shed_id');
  if (error) throw mapRpcError(error);
  if (!data.length)
    throw new AdministrativeHttpError(
      404,
      'NOT_FOUND',
      'Flock placements not found.',
    );
  return flockLiveCountsSchema.parse({ flockId, placements: data });
}

export async function readFlockMovements(
  supabase: AuthenticatedSession['supabase'],
  flockId: string,
) {
  const { data, error } = await supabase
    .from('flock_movements')
    .select(
      'id,sourceShedId:source_shed_id,destinationShedId:destination_shed_id,movementDate:movement_date,birdCount:bird_count',
    )
    .eq('flock_id', flockId)
    .order('movement_date', { ascending: false })
    .order('id')
    .limit(50);
  if (error) throw mapRpcError(error);
  return flockMovementListSchema.parse({ movements: data });
}

export async function readFlockStages(
  supabase: AuthenticatedSession['supabase'],
  flockId: string,
  limit: number,
) {
  const { data, error } = await supabase
    .from('flock_stages')
    .select('id,stage,recorded_at')
    .eq('flock_id', flockId)
    .order('recorded_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw mapRpcError(error);
  return data;
}
