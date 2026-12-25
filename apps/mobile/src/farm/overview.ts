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

export interface DoseReminder {
  flockId: string;
  batch: string;
  scheduleId: string;
  vaccine: string;
  dose: string;
  dueDate: string;
  status: 'Overdue' | 'Due today' | 'Upcoming';
}

export function scopedRows<T extends { shedId: string }>(
  rows: T[],
  shedId: string,
) {
  return shedId ? rows.filter((row) => row.shedId === shedId) : rows;
}

export async function loadDoseReminders(
  api: Pick<ApiClient, 'getFlockVaccinationSchedule'>,
  placements: BirdCount[],
  signal: AbortSignal,
) {
  // A split flock has one schedule, even when it appears in several sheds.
  const flocks = [
    ...new Map(placements.map((row) => [row.flockId, row.batch])),
  ];
  const reminders: DoseReminder[] = [];
  for (let start = 0; start < flocks.length && !signal.aborted; start += 4) {
    await Promise.all(
      flocks.slice(start, start + 4).map(async ([flockId, batch]) => {
        const { asOf, doses } = await api.getFlockVaccinationSchedule(flockId, {
          signal,
        });
        for (const row of doses) {
          if (!row.reminderVisible || row.vaccinationDate || !row.dueDate)
            continue;
          reminders.push({
            flockId,
            batch,
            scheduleId: row.id,
            vaccine: row.vaccineName,
            dose: row.doseLabel,
            dueDate: row.dueDate,
            status:
              row.dueDate < asOf
                ? 'Overdue'
                : row.dueDate === asOf
                  ? 'Due today'
                  : 'Upcoming',
          });
        }
      }),
    );
  }
  return reminders.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      a.batch.localeCompare(b.batch) ||
      a.scheduleId.localeCompare(b.scheduleId),
  );
}
