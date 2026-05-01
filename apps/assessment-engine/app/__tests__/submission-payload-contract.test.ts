import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateSubmissionPayload } from '../../lib/submission-payload';

const idA = '2f53f4af-6b06-4559-a67a-82fdff74ceee';
const idB = '9f49748b-525a-4fc5-8ff4-a7b6d6f038ca';
const idC = 'd102eeb7-071b-4c95-8aa4-cfca3a08f10e';
const idD = '1cf2c3e0-a171-4737-b2dc-1f7f56e45351';

describe('submission payload contract', () => {
  it('accepts valid payload', () => {
    const result = validateSubmissionPayload({
      applicationId: idA,
      candidateId: idB,
      expectedQuestionsCount: 2,
      answers: [
        { questionId: idC, selectedAnswer: 'A' },
        { questionId: idD, selectedAnswer: 'B' },
      ],
    });
    assert.equal(result.valid, true);
  });

  it('rejects duplicate question ids', () => {
    const result = validateSubmissionPayload({
      applicationId: idA,
      candidateId: idB,
      expectedQuestionsCount: 2,
      answers: [
        { questionId: idC, selectedAnswer: 'A' },
        { questionId: idC, selectedAnswer: 'B' },
      ],
    });
    assert.equal(result.valid, false);
  });
});
