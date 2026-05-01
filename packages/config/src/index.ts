import { z } from 'zod';

export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_TRANSITION_SECRET: z.string().min(32),
  SENTRY_DSN: z.string().optional(),
});

export type BaseEnv = z.infer<typeof baseEnvSchema>;

export const parseEnv = (input: Record<string, string | undefined>): BaseEnv =>
  baseEnvSchema.parse(input);