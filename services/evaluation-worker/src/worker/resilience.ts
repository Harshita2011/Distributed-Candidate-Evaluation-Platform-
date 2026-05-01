export const isTransientError = (message: string): boolean => {
  const lowered = message.toLowerCase();
  return (
    lowered.includes('redis') ||
    lowered.includes('econnreset') ||
    lowered.includes('timeout') ||
    lowered.includes('deadlock') ||
    lowered.includes('too many connections')
  );
};

export const shouldReplayFailedJob = (retryCount: number, maxRetries: number): boolean =>
  retryCount < maxRetries;
