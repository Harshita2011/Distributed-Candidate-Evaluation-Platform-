import { computeScore } from '../scoring';

describe('computeScore', () => {
  it('computes deterministic exact-match score', () => {
    const result = computeScore([
      { selectedAnswer: 'A', correctAnswer: 'A' },
      { selectedAnswer: 'C', correctAnswer: 'C' },
      { selectedAnswer: 'D', correctAnswer: 'B' },
    ]);

    expect(result).toEqual({ score: 2, percentage: (2 / 3) * 100, total: 3 });
  });

  it('returns zero score for empty input', () => {
    expect(computeScore([])).toEqual({ score: 0, percentage: 0, total: 0 });
  });
});