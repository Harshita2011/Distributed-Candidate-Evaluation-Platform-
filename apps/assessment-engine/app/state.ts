export function canSubmitAllQuestions(questionCount: number, answerCount: number): boolean {
  return questionCount > 0 && questionCount === answerCount;
}
