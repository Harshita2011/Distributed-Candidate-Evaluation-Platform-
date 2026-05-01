import test from 'node:test';
import assert from 'node:assert/strict';
import { canSubmitAllQuestions } from '../state';

test('assessment submit guard', () => {
  assert.equal(canSubmitAllQuestions(3, 3), true);
  assert.equal(canSubmitAllQuestions(3, 2), false);
  assert.equal(canSubmitAllQuestions(0, 0), false);
});
