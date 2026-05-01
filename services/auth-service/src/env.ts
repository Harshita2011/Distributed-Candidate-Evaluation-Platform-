const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const requireMinLength = (name: string, minLength: number): string => {
  const value = requireEnv(name);
  if (value.length < minLength) {
    throw new Error(`Environment variable ${name} must be at least ${minLength} characters`);
  }
  return value;
};

export const authEnv = {
  port: Number(requireEnv('AUTH_SERVICE_PORT')),
  databaseUrl: requireEnv('DATABASE_URL'),
  redisUrl: requireEnv('REDIS_URL'),
  accessSecret: requireMinLength('JWT_ACCESS_SECRET', 32),
  transitionSecret: requireMinLength('JWT_TRANSITION_SECRET', 32),
  employerEmail: requireEnv('EMPLOYER_EMAIL'),
  employerPassword: requireMinLength('EMPLOYER_PASSWORD', 8),
};

