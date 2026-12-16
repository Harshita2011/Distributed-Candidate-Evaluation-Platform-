import { spawn, spawnSync, ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const DATABASE_URL = 'postgresql://postgres:postgres@localhost:5435/zetheta?schema=public';
const REDIS_URL = 'redis://localhost:6379';
const JWT_ACCESS_SECRET = 'replace_with_a_minimum_32_characters_secret_access';
const JWT_TRANSITION_SECRET = 'replace_with_a_minimum_32_characters_secret_transition';
const EMPLOYER_EMAIL = 'employer@zetheta.dev';
const EMPLOYER_PASSWORD = 'replace_with_strong_employer_password';

const GATEWAY_URL = 'http://localhost:4000';
const AUTH_URL = 'http://localhost:4001';
const ASSESSMENT_URL = 'http://localhost:3002';

const children: ChildProcess[] = [];

function launch(name: string, command: string, args: string[], extraEnv: Record<string, string> = {}) {
  const logDir = path.join(process.cwd(), '.tmp-logs');
  fs.mkdirSync(logDir, { recursive: true });
  const outFd = fs.openSync(path.join(logDir, `${name}.out.log`), 'w');
  const errFd = fs.openSync(path.join(logDir, `${name}.err.log`), 'w');
  const child = spawn(command, args, {
    cwd: process.cwd(),
    stdio: ['ignore', outFd, errFd],
    shell: true,
    env: {
      ...process.env,
      DATABASE_URL,
      REDIS_URL,
      JWT_ACCESS_SECRET,
      JWT_TRANSITION_SECRET,
      EMPLOYER_EMAIL,
      EMPLOYER_PASSWORD,
      AUTH_SERVICE_PORT: '4001',
      API_GATEWAY_PORT: '4000',
      AUTH_SERVICE_URL: AUTH_URL,
      WORKER_METRICS_PORT: '4010',
      NEXT_PUBLIC_API_GATEWAY_URL: GATEWAY_URL,
      API_GATEWAY_URL: GATEWAY_URL,
      NEXT_PUBLIC_ASSESSMENT_URL: ASSESSMENT_URL,
      ...extraEnv,
    },
  });
  children.push(child);
}

function cleanup() {
  for (const child of children) {
    try {
      if (process.platform === 'win32' && child.pid) {
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        child.kill('SIGKILL');
      }
    } catch {
      // ignore
    }
  }
}

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});

process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

launch('auth-service', 'node', ['services/auth-service/dist/main.js']);
launch('api-gateway', 'node', ['services/api-gateway/dist/main.js']);
launch('evaluation-worker', 'node', ['services/evaluation-worker/dist/main.js']);
launch('assessment-engine', 'npx', ['next', 'start', 'apps/assessment-engine', '-p', '3002']);
launch('candidate-portal', 'npx', ['next', 'start', 'apps/candidate-portal', '-p', '3001']);
launch('employer-dashboard', 'npx', ['next', 'start', 'apps/employer-dashboard', '-p', '3003']);

console.log('Started all 6 Zetheta services on ports 3001, 3002, 3003, 4000, 4001, 4010.');
setInterval(() => {}, 60_000);
