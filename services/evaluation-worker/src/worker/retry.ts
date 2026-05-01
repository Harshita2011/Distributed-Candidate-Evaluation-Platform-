export const computeNextRetryAt = (baseMs: number = Date.now(), delayMs: number = 60_000): Date =>
  new Date(baseMs + delayMs);

export const buildReplayJobId = (submissionId: string, retryCount: number): string =>
  `${submissionId}-${retryCount + 1}`;

