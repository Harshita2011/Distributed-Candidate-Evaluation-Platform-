import test from 'node:test';
import assert from 'node:assert/strict';
import { canStartAssessment } from '../state';

test('candidate portal start assessment state', () => {
  assert.equal(canStartAssessment(true, false), true);
  assert.equal(canStartAssessment(false, false), false);
  assert.equal(canStartAssessment(true, true), false);
});
