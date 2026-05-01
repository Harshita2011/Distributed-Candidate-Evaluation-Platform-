export type SubmissionAnswer = {
  questionId: string;
  selectedAnswer: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateSubmissionPayload(input: {
  applicationId?: string;
  candidateId?: string;
  answers?: SubmissionAnswer[];
  expectedQuestionsCount: number;
}): { valid: true } | { valid: false; message: string } {
  if (!input.applicationId || !input.candidateId || !input.answers?.length) {
    return { valid: false, message: 'applicationId, candidateId and answers are required' };
  }
  if (!UUID_PATTERN.test(input.applicationId) || !UUID_PATTERN.test(input.candidateId)) {
    return { valid: false, message: 'Invalid identifiers' };
  }
  const uniqueQuestionIds = new Set(input.answers.map((answer) => answer.questionId));
  if (uniqueQuestionIds.size !== input.answers.length) {
    return { valid: false, message: 'Duplicate questionIds are not allowed' };
  }
  const malformedAnswer = input.answers.find(
    (answer) => !UUID_PATTERN.test(answer.questionId) || !answer.selectedAnswer?.trim(),
  );
  if (malformedAnswer) {
    return { valid: false, message: 'Invalid answer payload integrity' };
  }
  if (input.answers.length !== input.expectedQuestionsCount) {
    return {
      valid: false,
      message: `Invalid answer count: expected ${input.expectedQuestionsCount}`,
    };
  }
  return { valid: true };
}
