import assert from 'node:assert/strict';
import test from 'node:test';
import { safeLocalDestination } from './navigation';

test('local redirects preserve report filters and stay on the browser origin after normalization', () => {
  const path = '/reports/lay?from=2026-12-14&to=2026-12-15#daily';
  assert.equal(safeLocalDestination(path), path);
  for (const value of [
    null,
    'https://example.test',
    '//example.test',
    '/a/..//example.test',
    '/%2e%2e//example.test',
  ]) {
    assert.equal(
      safeLocalDestination(value, '/reset-password'),
      '/reset-password',
    );
  }
});
