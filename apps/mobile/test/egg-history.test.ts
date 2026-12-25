import assert from 'node:assert/strict';
import test from 'node:test';
import { trayEquivalent } from '../src/farm/egg-history';
import {
  chooseCollectionShed,
  newCollectionDraft,
} from '../src/screens/egg-collection-draft';

test('tray equivalents distinguish a zero entry, loose eggs, full trays and mixed counts', () => {
  assert.equal(trayEquivalent(0), '0 loose');
  assert.equal(trayEquivalent(7), '7 loose');
  assert.equal(trayEquivalent(30), '1 tray');
  assert.equal(trayEquivalent(62), '2 trays + 2 loose');
});

test('changing sheds requires a fresh attribution but preserves grade, shift and quantity', () => {
  const draft = {
    ...newCollectionDraft(),
    shift: 'AM',
    gradeId: 'large',
    shedId: 'north',
    flockId: 'batch',
  };
  draft.quantities.good.trays = '1';
  assert.equal(chooseCollectionShed(draft, 'north').flockId, 'batch');
  assert.deepEqual(chooseCollectionShed(draft, 'south'), {
    ...draft,
    shedId: 'south',
    flockId: '',
  });
  assert.equal(
    chooseCollectionShed({ ...draft, flockId: 'shed' }, 'south').flockId,
    '',
  );
});
