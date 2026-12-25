import type { AuthenticatedSession } from './session-context';
import { mapRpcError } from './admin-api';
import {
  collectionFlocksSchema,
  type CollectionFlock,
} from '@poultry/validation';

// Read the latest stage before checking its label. Filtering the stage history
// by label in the query would also match former Layers.
export async function listCollectionFlocks(
  supabase: AuthenticatedSession['supabase'],
  shedId?: string,
) {
  const choices: CollectionFlock[] = [];
  const pageSize = 100;
  for (let start = 0; ;) {
    const query = supabase
      .from('flocks')
      .select(
        'id,batchCode:batch_code,placements:flock_placements!inner(shedId:shed_id,liveBirdCount:live_bird_count),stages:flock_stages(stage)',
        { count: 'exact' },
      )
      .gt('placements.live_bird_count', 0)
      .order('arrival_date', { ascending: false })
      .order('id')
      .order('recorded_at', { referencedTable: 'stages', ascending: false })
      .order('id', { referencedTable: 'stages', ascending: false })
      .limit(1, { referencedTable: 'stages' })
      .range(start, start + pageSize - 1);
    if (shedId) query.eq('placements.shed_id', shedId);
    const { data, error, count } = await query;
    if (error) throw mapRpcError(error);
    if (count === null || (!data.length && start < count))
      throw new Error('Incomplete flock list.');
    for (const { id, batchCode, placements, stages } of data) {
      if (stages[0]?.stage.trim().toLowerCase() !== 'layers') continue;
      const shedIds = placements
        .filter((p) => p.liveBirdCount > 0)
        .map((p) => p.shedId);
      if (shedIds.length) choices.push({ id, batchCode, shedIds });
    }
    start += data.length;
    if (start >= count) return collectionFlocksSchema.parse(choices);
  }
}
