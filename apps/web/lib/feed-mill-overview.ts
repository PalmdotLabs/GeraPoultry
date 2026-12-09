import { feedUnits } from './shed-metrics';

export const feedMillReadPageSize = 500;

export type FeedProductionWindow = { from: string; to: string };

type ReadPageResult<Row> = {
  data: Row[] | null;
  error: unknown;
};

export function feedProductionWindow(today: string): FeedProductionWindow {
  const end = new Date(`${today}T00:00:00Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 6);
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

export async function readAllFeedMillPages<Row>(
  readPage: (offset: number, pageSize: number) => Promise<ReadPageResult<Row>>,
) {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += feedMillReadPageSize) {
    const { data, error } = await readPage(offset, feedMillReadPageSize);
    if (error || data === null) return null;
    rows.push(...data);
    if (data.length < feedMillReadPageSize) return rows;
  }
}

export function feedQuantityUnits(quantity: string | null) {
  if (!quantity || !/^\d+(?:\.\d{1,40})?$/.test(quantity)) return null;
  return feedUnits(quantity);
}

export function summarizeFeedProduction(
  rows: readonly { produced_kg: string | null }[],
) {
  let units = 0n;
  for (const row of rows) {
    const quantity = feedQuantityUnits(row.produced_kg);
    if (quantity === null) return null;
    units += quantity;
  }
  return { units, batchCount: rows.length };
}

export function feedBarPercentage(value: bigint, maximum: bigint) {
  if (maximum === 0n) return 0;
  return Number((value * 10_000n) / maximum) / 100;
}

export function getFeedMillAccess(permissions: readonly string[]) {
  const can = (code: string) => permissions.includes(code);
  const any = (...codes: string[]) => codes.some(can);
  const canReadIngredients = can('purchases.read');
  const canReadProduction = can('feed.production.read');
  const canReadFinished = any(
    'feed.production.read',
    'feed.distribution.read',
    'feed.distribution.create',
    'feed.sales.read',
    'feed.sales.create',
  );
  const canCreateProduction = can('feed.production.create');
  const canAccess = any(
    'purchases.read',
    'feed.formulas.read',
    'feed.formulas.manage',
    'feed.production.read',
    'feed.production.create',
    'feed.distribution.read',
    'feed.distribution.create',
    'feed.sales.read',
    'feed.sales.create',
  );
  return {
    canAccess,
    canReadIngredients,
    canReadProduction,
    canReadFinished,
    canCreateProduction,
  };
}
