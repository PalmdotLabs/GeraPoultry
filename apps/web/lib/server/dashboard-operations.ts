import 'server-only';

import type { AuthenticatedSession } from './session-context';
import { readShedBirds, readShedFlockHealth } from './shed-operations';

type Client = AuthenticatedSession['supabase'];
const salesPageSize = 500;

export async function readDailyEggSales(client: Client, today: string) {
  let eggs = 0n;
  let paise = 0n;
  let read = 0;

  while (true) {
    const { data, error, count } = await client
      .from('egg_sale_history')
      .select('egg_count::text,total_amount', { count: 'exact' })
      .eq('sold_on', today)
      .order('id')
      .range(read, read + salesPageSize - 1);
    if (error || !data || count === null) return null;

    for (const { egg_count, total_amount } of data) {
      if (
        !egg_count ||
        !/^\d+$/.test(egg_count) ||
        !total_amount ||
        !/^\d+(\.\d{1,2})?$/.test(total_amount)
      )
        return null;
      const [rupees, cents = ''] = total_amount.split('.');
      eggs += BigInt(egg_count);
      paise += BigInt(rupees) * 100n + BigInt(cents.padEnd(2, '0'));
    }
    read += data.length;
    if (read === count) return { eggs, paise, count };
    if (read > count || !data.length) return null;
  }
}

export async function readDashboardVaccineReminders(
  client: Client,
  today: string,
) {
  const birds = await readShedBirds(client);
  const batches = new Map(
    birds.flatMap(({ flock_id, flocks }) =>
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
