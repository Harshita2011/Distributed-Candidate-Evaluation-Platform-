import test from 'node:test';
import assert from 'node:assert/strict';
import { sortCandidates } from '../state';

test('dashboard candidate sort by score', () => {
  const sorted = sortCandidates(
    [
      { name: 'Zed', status: 'APPLIED', score: null },
      { name: 'Amy', status: 'EVALUATED', score: 8 },
      { name: 'Bob', status: 'ATTEMPTED', score: 4 },
    ],
    'score',
  );

  assert.deepEqual(sorted.map((item) => item.name), ['Amy', 'Bob', 'Zed']);
});
