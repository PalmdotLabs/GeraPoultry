import 'server-only';

import {
  feedQuantityUnits,
  readAllFeedMillPages,
  summarizeFeedProduction,
  type FeedProductionWindow,
} from '../feed-mill-overview';
import type { AuthenticatedSession } from './session-context';

type Client = AuthenticatedSession['supabase'];

export type FeedMillIngredientOverview = {
  rows: { id: string; name: string; units: bigint; lowStock: boolean }[];
  totalUnits: bigint;
  lowStockCount: number;
};

export type FeedMillFinishedOverview = {
  rows: { id: string; name: string; units: bigint }[];
  totalUnits: bigint;
};

export type FeedMillProductionOverview = {
  units: bigint;
  batchCount: number;
  window: FeedProductionWindow;
};

export type FeedMillRecentBatch = {
  id: string;
  name: string;
  version: number;
  produced_on: string;
  units: bigint;
};

export async function readFeedMillIngredients(client: Client) {
  const rows = await readAllFeedMillPages(async (offset, pageSize) =>
    client
      .from('feed_ingredient_stock')
      .select('id,name,quantity_kg,low_stock')
      .order('name')
      .order('id')
      .range(offset, offset + pageSize - 1),
  );
  if (!rows) return null;

  const balances: {
    id: string;
    name: string;
    units: bigint;
    lowStock: boolean;
  }[] = [];
  let totalUnits = 0n;
  let lowStockCount = 0;
  for (const row of rows) {
    const units = feedQuantityUnits(row.quantity_kg);
    if (units === null) return null;
    const lowStock = row.low_stock === true;
    if (lowStock) lowStockCount += 1;
    totalUnits += units;
    balances.push({ id: row.id, name: row.name, units, lowStock });
  }
  return { rows: balances, totalUnits, lowStockCount };
}

export async function readFeedMillFinishedStock(client: Client) {
  const rows = await readAllFeedMillPages(async (offset, pageSize) =>
    client
      .from('finished_feed_stock')
      .select('id,name,quantity_kg')
      .order('name')
      .order('id')
      .range(offset, offset + pageSize - 1),
  );
  if (!rows) return null;

  const balances: { id: string; name: string; units: bigint }[] = [];
  let totalUnits = 0n;
  for (const row of rows) {
    const units = feedQuantityUnits(row.quantity_kg);
    if (units === null || row.id === null || row.name === null) return null;
    totalUnits += units;
    balances.push({ id: row.id, name: row.name, units });
  }
  return { rows: balances, totalUnits };
}

export async function readFeedMillProduction(
  client: Client,
  window: FeedProductionWindow,
) {
  const rows = await readAllFeedMillPages(async (offset, pageSize) =>
    client
      .from('feed_batch_history')
      .select('id,produced_kg')
      .gte('produced_on', window.from)
      .lte('produced_on', window.to)
      .order('produced_on')
      .order('id')
      .range(offset, offset + pageSize - 1),
  );
  if (!rows) return null;
  const summary = summarizeFeedProduction(rows);
  return summary ? { ...summary, window } : null;
}

export async function readFeedMillRecentBatches(client: Client) {
  const { data, error } = await client
    .from('feed_batch_history')
    .select('id,name,version,produced_on,produced_kg')
    .order('produced_on', { ascending: false })
    .order('id')
    .limit(5);
  if (error || data === null) return null;

  const batches = [];
  for (const row of data) {
    const units = feedQuantityUnits(row.produced_kg);
    if (units === null) return null;
    batches.push({ ...row, units });
  }
  return batches;
}
