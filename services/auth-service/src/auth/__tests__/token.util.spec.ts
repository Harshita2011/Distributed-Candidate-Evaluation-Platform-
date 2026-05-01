import { getTransitionExpiry, isTransitionExpired, TRANSITION_TTL_SECONDS } from '../token.util';

describe('token.util', () => {
  it('sets transition expiry to exactly 60 seconds', () => {
    const issuedAt = 100;
    expect(getTransitionExpiry(issuedAt)).toBe(issuedAt + TRANSITION_TTL_SECONDS);
  });

  it('returns false when token is still valid at exp boundary', () => {
    expect(isTransitionExpired(160, 160)).toBe(false);
  });

  it('returns true when token is after exp', () => {
    expect(isTransitionExpired(160, 161)).toBe(true);
  });
});