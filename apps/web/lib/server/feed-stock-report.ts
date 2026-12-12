import 'server-only';

import { feedQuantityUnits, readAllFeedMillPages } from '../feed-mill-overview';
import type { FeedActivitySection } from '../feed-stock-report';
import type { AuthenticatedSession } from './session-context';

type Client = AuthenticatedSession['supabase'];
type Range = { from: string; to: string };

type FeedRecord = {
  id: string;
  date: string;
  formula: string;
  detail: string;
  quantity: string | null;
  direction?: 'Transferred' | 'Returned';
  cost?: string;
};

async function readFeedRecords(
  client: Client,
  dates: Range,
  section: FeedActivitySection,
): Promise<FeedRecord[] | null> {
  const { from, to } = dates;
  switch (section) {
    case 'production': {
      const rows = await readAllFeedMillPages(async (offset, size) =>
        client
          .from('feed_batch_history')
          .select(
            'id,produced_on,name,version,produced_kg,cost_per_kg,ingredient_cost',
          )
          .gte('produced_on', from)
          .lte('produced_on', to)
          .order('produced_on', { ascending: false })
          .order('id')
          .range(offset, offset + size - 1),
      );
      if (
        !rows ||
        rows.some(
          (row) => row.cost_per_kg === null || row.ingredient_cost === null,
        )
      )
        return null;
      return rows.map((row) => ({
        id: row.id,
        date: row.produced_on,
        formula: row.name,
        detail: `Version ${row.version}`,
        quantity: row.produced_kg,
        cost: `₹${row.cost_per_kg}/kg · ₹${row.ingredient_cost} ingredients`,
      }));
    }
    case 'movements': {
      const rows = await readAllFeedMillPages(async (offset, size) =>
        client
          .from('feed_shed_history')
          .select('id,moved_on,formula_name,shed_name,quantity_kg,direction')
          .gte('moved_on', from)
          .lte('moved_on', to)
          .order('moved_on', { ascending: false })
          .order('id')
          .range(offset, offset + size - 1),
      );
      if (
        !rows ||
        rows.some(
          ({ direction }) => direction !== 'transfer' && direction !== 'return',
        )
      )
        return null;
      return rows.map((row) => ({
        id: row.id,
        date: row.moved_on,
        formula: row.formula_name,
        detail: row.shed_name,
        quantity: row.quantity_kg,
        direction: row.direction === 'return' ? 'Returned' : 'Transferred',
      }));
    }
    case 'sales': {
      const rows = await readAllFeedMillPages(async (offset, size) =>
        client
          .from('feed_sale_history')
          .select(
            'id,sold_on,formula_name,customer_name,quantity_kg,total_amount',
          )
          .gte('sold_on', from)
          .lte('sold_on', to)
          .order('sold_on', { ascending: false })
          .order('id')
          .range(offset, offset + size - 1),
      );
      if (!rows || rows.some(({ total_amount }) => total_amount === null))
        return null;
      return rows.map((row) => ({
        id: row.id,
        date: row.sold_on,
        formula: row.formula_name,
        detail: row.customer_name,
        quantity: row.quantity_kg,
        cost: `₹${row.total_amount}`,
      }));
    }
  }
}

export async function readFeedActivity(
  client: Client,
  dates: Range,
  section: FeedActivitySection,
) {
  const records = await readFeedRecords(client, dates, section);
  if (!records) return null;
  const rows = [];
  let total = 0n;
  let returned = 0n;
  for (const { quantity, ...record } of records) {
    const units = feedQuantityUnits(quantity);
    if (units === null) return null;
    if (record.direction === 'Returned') returned += units;
    else total += units;
    rows.push({ ...record, units });
  }
  return { rows, total, returned };
}
