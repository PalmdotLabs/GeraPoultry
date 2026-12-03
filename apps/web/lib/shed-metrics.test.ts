import assert from 'node:assert/strict';
import test from 'node:test';
import { feedUnits, flockAge, formatFeed } from './shed-metrics';

test('feed movements retain exact decimal quantities through summation and returns', () => {
  assert.equal(
    formatFeed(feedUnits('0.10') + feedUnits('0.2') - feedUnits('0.04')),
    '0.26 kg',
  );
  assert.equal(
    formatFeed(feedUnits('1.25') - feedUnits('1.2501')),
    '−0.0001 kg',
  );
  assert.equal(
    formatFeed(feedUnits('99999999999999999999.001') + feedUnits('0.009')),
    '9,99,99,99,99,99,99,99,99,999.01 kg',
  );
});

test('current age adds elapsed calendar days to day- or week-based arrival age', () => {
  const arrival = {
    arrival_date: '2026-11-30',
    age_at_arrival: 2,
    age_unit: 'weeks',
  };
  assert.equal(flockAge(arrival, '2026-12-03'), '2 weeks 3 days');
  assert.equal(
    flockAge({ ...arrival, age_at_arrival: 6, age_unit: 'days' }, '2026-12-01'),
    '1 week',
  );
  assert.equal(flockAge(arrival, '2026-11-29'), 'Arrives 2026-11-30');
});
