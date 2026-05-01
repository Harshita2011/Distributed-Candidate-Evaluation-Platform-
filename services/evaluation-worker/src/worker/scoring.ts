export const computeScore = (
  answers: Array<{ selectedAnswer: string; correctAnswer: string }>,
): { score: number; percentage: number; total: number } => {
  const total = answers.length;
  if (!total) {
    return { score: 0, percentage: 0, total: 0 };
  }

  const score = answers.filter((item) => item.selectedAnswer === item.correctAnswer).length;
  const percentage = (score / total) * 100;

  return { score, percentage, total };
};