const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export const workerEnv = {
  redisUrl: requireEnv('REDIS_URL'),
  databaseUrl: requireEnv('DATABASE_URL'),
  metricsPort: Number(requireEnv('WORKER_METRICS_PORT')),
  concurrency: Number(process.env.WORKER_CONCURRENCY ?? '4'),
  cleanupIntervalMs: Number(process.env.WORKER_CLEANUP_INTERVAL_MS ?? '300000'),
  failedJobRetentionMs: Number(process.env.WORKER_FAILED_JOB_RETENTION_MS ?? '604800000'),
};
