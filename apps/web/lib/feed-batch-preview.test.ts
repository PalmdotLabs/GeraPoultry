import assert from 'node:assert/strict';
import test from 'node:test';
import { previewFeedBatch } from './feed-batch-preview';

test('scales a recipe and distinguishes an exact balance from a shortage', () => {
  const rows = previewFeedBatch(
    '125.5',
    '100',
    [
      { ingredientId: 'a', ingredientName: 'Maize', quantityKg: '60' },
      { ingredientId: 'b', ingredientName: 'Bran', quantityKg: '30' },
      { ingredientId: 'c', ingredientName: 'Premix', quantityKg: '10' },
    ],
    new Map([
      ['a', '75.30'],
      ['b', '37.64999'],
    ]),
  );

  assert.deepEqual(
    rows.map(({ requiredKg, short, availableKg }) => [
      requiredKg,
      short,
      availableKg,
    ]),
    [
      ['75.3', false, '75.30'],
      ['37.65', true, '37.64999'],
      ['12.55', false, undefined],
    ],
  );
});

test('cumulative rounding assigns the remainder in ingredient ID order', () => {
  const rows = previewFeedBatch(
    '1',
    '3',
    ['c', 'b', 'a'].map((id) => ({
      ingredientId: id,
      ingredientName: id,
      quantityKg: '1',
    })),
    new Map(),
  );
  assert.deepEqual(
    rows.map(({ ingredientId, requiredKg }) => [ingredientId, requiredKg]),
    [
      ['a', `0.${'3'.repeat(96)}`],
      ['b', `0.${'3'.repeat(95)}4`],
      ['c', `0.${'3'.repeat(96)}`],
    ],
  );
});
