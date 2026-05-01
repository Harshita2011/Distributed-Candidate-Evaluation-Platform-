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

export const gatewayEnv = {
  port: Number(requireEnv('API_GATEWAY_PORT')),
  authServiceUrl: requireEnv('AUTH_SERVICE_URL'),
  redisUrl: requireEnv('REDIS_URL'),
  accessSecret: requireMinLength('JWT_ACCESS_SECRET', 32),
  authProxyTimeoutMs: Number(process.env.AUTH_PROXY_TIMEOUT_MS ?? '5000'),
  authCircuitFailureThreshold: Number(process.env.AUTH_CIRCUIT_FAILURE_THRESHOLD ?? '5'),
  authCircuitResetMs: Number(process.env.AUTH_CIRCUIT_RESET_MS ?? '15000'),
};
