import { isTransientError, shouldReplayFailedJob } from '../resilience';

describe('chaos resilience contracts', () => {
  it('redis outage is classified as transient', () => {
    expect(isTransientError('Redis connection timeout')).toBe(true);
  });

  it('db transient failure is classified as transient', () => {
    expect(isTransientError('deadlock detected while updating scores')).toBe(true);
  });

  it('worker crash recovery supports replay before max retries', () => {
    expect(shouldReplayFailedJob(2, 5)).toBe(true);
    expect(shouldReplayFailedJob(5, 5)).toBe(false);
  });
});
