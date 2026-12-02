import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveReportRange } from './report-date';

test('date ranges retain legacy one-day links and include both boundaries', () => {
  assert.deepEqual(resolveReportRange({}, '2026-12-02'), {
    from: '2026-12-02',
    to: '2026-12-02',
    valid: true,
  });
  assert.deepEqual(resolveReportRange({ date: '2026-11-30' }), {
    from: '2026-11-30',
    to: '2026-11-30',
    valid: true,
  });
  assert.deepEqual(
    resolveReportRange({ from: '2026-11-30', to: '2026-12-01' }),
    {
      from: '2026-11-30',
      to: '2026-12-01',
      valid: true,
    },
  );
});

test('date ranges reject invalid dates, duplicate parameters and reversed bounds', () => {
  for (const input of [
    { date: '2026-02-29' },
    { from: ['2026-11-30', '2026-12-01'] },
    { from: '2026-12-01', to: '2026-11-30' },
  ]) {
    assert.equal(resolveReportRange(input).valid, false);
  }
});
