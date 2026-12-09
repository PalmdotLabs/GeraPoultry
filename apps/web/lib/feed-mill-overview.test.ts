import assert from 'node:assert/strict';
import test from 'node:test';
import { formatFeed } from './shed-metrics';
import {
  feedBarPercentage,
  feedProductionWindow,
  feedQuantityUnits,
  getFeedMillAccess,
  readAllFeedMillPages,
  summarizeFeedProduction,
} from './feed-mill-overview';

test('the seven-production-day window includes both Asia/Kolkata farm dates', () => {
  const window = feedProductionWindow('2026-12-09');
  assert.deepEqual(window, { from: '2026-12-03', to: '2026-12-09' });

  const rows = [
    { produced_on: '2026-12-02', produced_kg: '100' },
    { produced_on: '2026-12-03', produced_kg: '0.10' },
    { produced_on: '2026-12-08', produced_kg: '0.20' },
    { produced_on: '2026-12-09', produced_kg: '0.30' },
    { produced_on: '2026-12-10', produced_kg: '100' },
  ].filter(
    ({ produced_on }) => produced_on >= window.from && produced_on <= window.to,
  );
  const summary = summarizeFeedProduction(rows);
  assert.equal(summary?.batchCount, 3);
  assert.equal(summary && formatFeed(summary.units), '0.6 kg');
  assert.deepEqual(feedProductionWindow('2027-01-01'), {
    from: '2026-12-26',
    to: '2027-01-01',
  });
});

test('paginated production totals include every batch, not only the recent five', async () => {
  const source = Array.from({ length: 501 }, (_, index) => ({
    id: String(index),
    produced_kg: index === 500 ? '1' : '0.5',
  }));
  const offsets: number[] = [];
  const rows = await readAllFeedMillPages(async (offset, pageSize) => {
    offsets.push(offset);
    return { data: source.slice(offset, offset + pageSize), error: null };
  });
  const summary = summarizeFeedProduction(rows ?? []);

  assert.deepEqual(offsets, [0, 500]);
  assert.equal(summary?.batchCount, 501);
  assert.equal(summary && formatFeed(summary.units), '251 kg');
});

test('a failed or incomplete page never becomes a partial or zero total', async () => {
  const failed = await readAllFeedMillPages(async () => ({
    data: null,
    error: new Error('read failed'),
  }));
  assert.equal(failed, null);

  let page = 0;
  const incomplete = await readAllFeedMillPages(async (offset, pageSize) => {
    page += 1;
    if (page === 2) return { data: null, error: new Error('read failed') };
    return {
      data: Array.from({ length: pageSize }, () => offset),
      error: null,
    };
  });
  assert.equal(incomplete, null);
  assert.equal(feedQuantityUnits(null), null);
  assert.equal(feedQuantityUnits('not-a-quantity'), null);
});

test('permissions independently expose stock, production, and recording', () => {
  assert.deepEqual(getFeedMillAccess(['purchases.read']), {
    canAccess: true,
    canReadIngredients: true,
    canReadProduction: false,
    canReadFinished: false,
    canCreateProduction: false,
  });
  assert.deepEqual(getFeedMillAccess(['feed.distribution.read']), {
    canAccess: true,
    canReadIngredients: false,
    canReadProduction: false,
    canReadFinished: true,
    canCreateProduction: false,
  });
  assert.deepEqual(getFeedMillAccess(['feed.production.create']), {
    canAccess: true,
    canReadIngredients: false,
    canReadProduction: false,
    canReadFinished: false,
    canCreateProduction: true,
  });
  assert.equal(getFeedMillAccess(['feed.formulas.manage']).canAccess, true);
  assert.equal(getFeedMillAccess(['admin.access']).canAccess, false);
});

test('stock bars retain zero balances and proportional non-zero balances', () => {
  const zero = feedQuantityUnits('0');
  const quarter = feedQuantityUnits('25.5');
  const maximum = feedQuantityUnits('102');
  assert(zero !== null && quarter !== null && maximum !== null);
  assert.equal(feedBarPercentage(zero, maximum), 0);
  assert.equal(feedBarPercentage(zero, zero), 0);
  assert.equal(feedBarPercentage(quarter, maximum), 25);
});
