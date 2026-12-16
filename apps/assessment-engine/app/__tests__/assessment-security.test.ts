import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateSubmissionPayload } from '../../lib/submission-payload';
import { canSubmitFromStatus } from '../../lib/submission-guard';

const validAppId = 'a0000000-0000-4000-8000-000000000001';
const validCandId = 'b0000000-0000-4000-8000-000000000001';
const q1Id = 'c0000000-0000-4000-8000-000000000001';
const q2Id = 'c0000000-0000-4000-8000-000000000002';

describe('Assessment Security & Submission Contracts', () => {
  describe('Payload Schema & ID Validation', () => {
    it('accepts fully compliant submission payload', () => {
      const result = validateSubmissionPayload({
        applicationId: validAppId,
        candidateId: validCandId,
        expectedQuestionsCount: 2,
        answers: [
          { questionId: q1Id, selectedAnswer: 'A' },
          { questionId: q2Id, selectedAnswer: 'C' },
        ],
      });
      assert.equal(result.valid, true);
    });

    it('rejects invalid or non-UUID applicationId', () => {
      const result = validateSubmissionPayload({
        applicationId: 'not-a-valid-uuid',
        candidateId: validCandId,
        expectedQuestionsCount: 1,
        answers: [{ questionId: q1Id, selectedAnswer: 'A' }],
      });
      assert.equal(result.valid, false);
      assert.equal(result.message, 'Invalid identifiers');
    });

    it('rejects invalid or non-UUID candidateId', () => {
      const result = validateSubmissionPayload({
        applicationId: validAppId,
        candidateId: 'invalid-cand-id',
        expectedQuestionsCount: 1,
        answers: [{ questionId: q1Id, selectedAnswer: 'A' }],
      });
      assert.equal(result.valid, false);
      assert.equal(result.message, 'Invalid identifiers');
    });

    it('rejects count mismatch when answers count differs from expected questions', () => {
      const result = validateSubmissionPayload({
        applicationId: validAppId,
        candidateId: validCandId,
        expectedQuestionsCount: 2,
        answers: [{ questionId: q1Id, selectedAnswer: 'A' }], // only 1 answer provided
      });
      assert.equal(result.valid, false);
      assert.equal(result.message, 'Invalid answer count: expected 2');
    });

    it('rejects submission with duplicate question IDs in answers', () => {
      const result = validateSubmissionPayload({
        applicationId: validAppId,
        candidateId: validCandId,
        expectedQuestionsCount: 2,
        answers: [
          { questionId: q1Id, selectedAnswer: 'A' },
          { questionId: q1Id, selectedAnswer: 'B' },
        ],
      });
      assert.equal(result.valid, false);
      assert.equal(result.message, 'Duplicate questionIds are not allowed');
    });

    it('rejects submission with empty selected answer', () => {
      const result = validateSubmissionPayload({
        applicationId: validAppId,
        candidateId: validCandId,
        expectedQuestionsCount: 1,
        answers: [{ questionId: q1Id, selectedAnswer: '   ' }],
      });
      assert.equal(result.valid, false);
      assert.equal(result.message, 'Invalid answer payload integrity');
    });

    it('rejects submission when missing required fields', () => {
      const result = validateSubmissionPayload({
        applicationId: '',
        candidateId: validCandId,
        expectedQuestionsCount: 1,
        answers: [{ questionId: q1Id, selectedAnswer: 'A' }],
      });
      assert.equal(result.valid, false);
      assert.equal(result.message, 'applicationId, candidateId and answers are required');
    });
  });

  describe('Lifecycle State Machine Guards', () => {
    it('allows submission strictly when application is in STARTED status', () => {
      assert.equal(canSubmitFromStatus('STARTED'), true);
    });

    it('rejects submission when application is in APPLIED status', () => {
      assert.equal(canSubmitFromStatus('APPLIED'), false);
    });

    it('rejects submission when application is already SUBMITTED (idempotency guard)', () => {
      assert.equal(canSubmitFromStatus('SUBMITTED'), false);
    });

    it('rejects submission when application is already EVALUATED', () => {
      assert.equal(canSubmitFromStatus('EVALUATED'), false);
    });
  });
});
