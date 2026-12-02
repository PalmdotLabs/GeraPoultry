import assert from 'node:assert/strict';
import test from 'node:test';
import {
  draftEggTotal,
  newCollectionDraft,
  parseEggCollectionDraft,
} from '../src/screens/egg-collection-draft';

const shedId = '13fe9ebc-a704-460d-8675-a55bac39db7f';
const gradeId = '74f95aac-a6db-4c14-8da4-f94522d48bc2';
const submissionId = '3ba857b4-70c5-4e07-b020-7780afc74902';

test('collection drafts default to the farm date across UTC midnight boundaries', () => {
  assert.equal(
    newCollectionDraft(new Date('2026-12-02T19:00:00Z')).collectionDate,
    '2026-12-03',
  );
});

test('mobile quantities and the visible total match the API tray conversion', () => {
  const draft = {
    ...newCollectionDraft(),
    collectionDate: '2026-12-02',
    shift: ' Morning ',
    shedId,
    gradeId,
  };
  draft.quantities.good = { trays: '2', looseEggs: '4' };
  draft.quantities.cracked.looseEggs = '3';
  draft.quantities.dirty.trays = '1';

  assert.equal(draftEggTotal(draft), 97);
  assert.deepEqual(parseEggCollectionDraft(draft, submissionId).data, {
    collectionDate: '2026-12-02',
    shift: 'Morning',
    shedId,
    gradeId,
    flockId: null,
    good: { trays: 2, looseEggs: 4 },
    cracked: { trays: 0, looseEggs: 3 },
    dirty: { trays: 1, looseEggs: 0 },
    submissionId,
  });

  for (const invalid of ['1e3', '1.5', '-1', '0x10']) {
    draft.quantities.good.trays = invalid;
    assert.equal(draftEggTotal(draft), null);
    assert.equal(parseEggCollectionDraft(draft, submissionId).success, false);
  }
});
