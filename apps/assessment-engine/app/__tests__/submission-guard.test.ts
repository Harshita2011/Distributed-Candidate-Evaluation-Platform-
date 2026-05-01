import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canSubmitFromStatus } from '../../lib/submission-guard';

describe('submission guard', () => {
  it('allows submit from STARTED only', () => {
    assert.equal(canSubmitFromStatus('STARTED'), true);
    assert.equal(canSubmitFromStatus('SUBMITTED'), false);
    assert.equal(canSubmitFromStatus('EVALUATED'), false);
  });
});

