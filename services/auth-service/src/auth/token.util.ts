export const TRANSITION_TTL_SECONDS = 60;
export const JWT_ISSUER = 'zetheta-auth';
export const JWT_AUDIENCE = 'zetheta-platform';
export const TRANSITION_AUDIENCE = 'assessment-engine';

export const getTransitionExpiry = (issuedAtEpoch: number): number => issuedAtEpoch + TRANSITION_TTL_SECONDS;

export const isTransitionExpired = (expEpoch: number, nowEpoch: number): boolean => nowEpoch > expEpoch;
