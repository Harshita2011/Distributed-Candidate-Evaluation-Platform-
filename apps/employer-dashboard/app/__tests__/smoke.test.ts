import test from 'node:test';
import assert from 'node:assert/strict';
import { sortCandidates } from '../state';

test('dashboard candidate sort by score', () => {
  const sorted = sortCandidates(
    [
      { candidateId: 'c-1', email: 'zed@zetheta.dev', name: 'Zed', status: 'APPLIED', score: null },
      { candidateId: 'c-2', email: 'amy@zetheta.dev', name: 'Amy', status: 'EVALUATED', score: 8 },
      { candidateId: 'c-3', email: 'bob@zetheta.dev', name: 'Bob', status: 'ATTEMPTED', score: 4 },
    ],
    'score',
  );

  assert.deepEqual(sorted.map((item) => item.name), ['Amy', 'Bob', 'Zed']);
});
