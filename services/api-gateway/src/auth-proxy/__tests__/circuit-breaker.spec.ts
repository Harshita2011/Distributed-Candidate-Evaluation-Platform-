import { CircuitBreaker } from '../../common/circuit-breaker';

describe('CircuitBreaker', () => {
  it('opens after threshold failures', () => {
    const breaker = new CircuitBreaker(2, 10_000);
    breaker.onFailure();
    expect(breaker.canAttempt()).toBe(true);
    breaker.onFailure();
    expect(breaker.canAttempt()).toBe(false);
  });
});
