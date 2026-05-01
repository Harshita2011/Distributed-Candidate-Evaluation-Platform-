export const TRANSITION_TTL_SECONDS = 60;

export const getTransitionExpiry = (issuedAtEpoch: number): number => issuedAtEpoch + TRANSITION_TTL_SECONDS;

export const isTransitionExpired = (expEpoch: number, nowEpoch: number): boolean => nowEpoch > expEpoch;