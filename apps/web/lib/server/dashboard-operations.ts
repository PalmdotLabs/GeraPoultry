import 'server-only';

import { readFlockStages } from './flock-details';
import type { AuthenticatedSession } from './session-context';
import {
  readShedBirds,
  readShedEggs,
  readShedFlockHealth,
} from './shed-operations';

type Client = AuthenticatedSession['supabase'];
type ShedBirds = ReturnType<typeof readShedBirds>;
const salesPageSize = 500;

export async function readDailyEggSales(client: Client, today: string) {
  let eggs = 0n;
  let read = 0;

  while (true) {
    const { data, error, count } = await client
      .from('egg_sale_history')
      .select('egg_count::text', { count: 'exact' })
      .eq('sold_on', today)
      .order('id')
      .range(read, read + salesPageSize - 1);
    if (error || !data || count === null) return null;

    for (const { egg_count } of data) {
      if (!egg_count || !/^\d+$/.test(egg_count)) return null;
      eggs += BigInt(egg_count);
    }
    read += data.length;
    if (read === count) return { eggs, count };
    if (read > count || !data.length) return null;
  }
}

export async function readDashboardHarvest(client: Client, today: string) {
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 6);
  const dates = Array.from({ length: 7 }, () => {
    const date = day.toISOString().slice(0, 10);
    day.setUTCDate(day.getUTCDate() + 1);
    return date;
  });
  const rows = await readShedEggs(client, { from: dates[0], to: today });
  const totals = new Map<string, bigint>();
  const attributed = new Set(
    rows
      .filter((r) => r.collection_date === today && r.flock_id)
      .map((r) => r.flock_id + '/' + r.shed_id),
  );
  for (const { collection_date, total_egg_count } of rows) {
    if (total_egg_count === null)
      throw new Error('Collection total is missing.');
    totals.set(
      collection_date,
      (totals.get(collection_date) ?? 0n) + BigInt(total_egg_count),
    );
  }
  return dates.map((date) => ({
    date,
    eggs: totals.get(date) ?? null,
    attributed: date === today ? attributed : undefined,
  }));
}

export async function readDashboardLayers(
  client: Client,
  today: string,
  birds: ShedBirds,
) {
  const liveByFlock = new Map<string, bigint>();
  for (const row of await birds) {
    if (!row.flocks || row.flocks.arrival_date > today) continue;
    liveByFlock.set(
      row.flock_id,
      (liveByFlock.get(row.flock_id) ?? 0n) + BigInt(row.live_bird_count),
    );
  }

  const flockIds = [...liveByFlock.keys()];
  const layers = new Set<string>();
  const byStage = new Map<string, bigint>();
  for (let index = 0; index < flockIds.length; index += 10) {
    const stages = await Promise.all(
      flockIds.slice(index, index + 10).map(async (id) => ({
        id,
        stage: (await readFlockStages(client, id, 1))[0]?.stage,
      })),
    );
    for (const { id, stage } of stages) {
      const key = stage?.trim() || 'Unassigned';
      byStage.set(key, (byStage.get(key) ?? 0n) + (liveByFlock.get(id) ?? 0n));
      if (stage?.trim().toLowerCase() === 'layers') {
        layers.add(id);
      }
    }
  }
  return {
    total: [...liveByFlock.values()].reduce((a, b) => a + b, 0n),

    byStage,
    placements: (await birds).filter(
      (b) => layers.has(b.flock_id) && b.live_bird_count > 0,
    ),
  };
}

export async function readDashboardVaccineReminders(
  client: Client,
  today: string,
  birds: ShedBirds,
) {
  const batches = new Map(
    (await birds).flatMap(({ flock_id, flocks }) =>
      flocks && flocks.arrival_date <= today
        ? [[flock_id, flocks.batch_code] as const]
        : [],
    ),
  );
  const health = await readShedFlockHealth(
    client,
    [...batches.keys()],
    today,
    false,
  );
  return [...health]
    .flatMap(([flockId, { doses }]) =>
      doses
        .filter((dose) => dose.reminder_visible && dose.due_date)
        .map((dose) => ({
          ...dose,
          flockId,
          batchCode: batches.get(flockId) ?? '',
        })),
    )
    .sort(
      (a, b) =>
        a.due_date.localeCompare(b.due_date) ||
        a.flockId.localeCompare(b.flockId) ||
        a.id.localeCompare(b.id),
    );
}
