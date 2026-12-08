import type { ApiClient } from '@poultry/api-client';
import type { EggCollectionList } from '@poultry/validation';

export type Collection = EggCollectionList['collections'][number];
export type BirdCount = {
  flockId: string;
  batch: string;
  shedId: string;
  count: number;
};
const perPage = 100;

export async function loadCollections(
  api: Pick<ApiClient, 'listEggCollections'>,
  date: string,
  signal: AbortSignal,
) {
  const records = new Map<string, Collection>();
  // The API sorts by date descending, so an older record marks the end of this day.
  for (let page = 1; !signal.aborted; page++) {
    const result = await api.listEggCollections({ page, perPage, signal });
    for (const row of result.collections) {
      if (row.collectionDate === date) records.set(row.id, row);
    }
    if (
      page * result.perPage >= result.total ||
      result.collections.some((row) => row.collectionDate < date)
    )
      break;
  }
  return [...records.values()];
}

export async function loadBirdCounts(
  api: Pick<ApiClient, 'listFlocks' | 'getFlockLiveCounts'>,
  signal: AbortSignal,
) {
  const counts = new Map<string, BirdCount[]>();
  for (let page = 1; !signal.aborted; page++) {
    const result = await api.listFlocks({ page, perPage, signal });
    // Use the live counts endpoint. The flock list exposes original housing counts.
    for (
      let offset = 0;
      offset < result.flocks.length && !signal.aborted;
      offset += 6
    ) {
      await Promise.all(
        result.flocks.slice(offset, offset + 6).map(async (flock) => {
          const detail = await api.getFlockLiveCounts(flock.id, { signal });
          counts.set(
            flock.id,
            detail.placements.map((placement) => ({
              flockId: flock.id,
              batch: flock.batchCode,
              shedId: placement.shedId,
              count: placement.liveBirdCount,
            })),
          );
        }),
      );
    }
    if (page * result.perPage >= result.total) break;
  }
  return [...counts.values()]
    .flat()
    .sort((a, b) => a.batch.localeCompare(b.batch));
}
