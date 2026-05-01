import { buildReplayJobId, computeNextRetryAt } from '../retry';

describe('retry helpers', () => {
  it('computes next retry timestamp using delay', () => {
    const next = computeNextRetryAt(1000, 60_000);
    expect(next.getTime()).toBe(61_000);
  });

  it('builds deterministic replay job id', () => {
    expect(buildReplayJobId('sub-1', 2)).toBe('sub-1-3');
  });
});

