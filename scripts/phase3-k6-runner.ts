import { spawn, spawnSync, ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DATABASE_URL = 'postgresql://postgres:postgres@localhost:5435/zetheta?schema=public';
const REDIS_URL = 'redis://localhost:6379';
const JWT_ACCESS_SECRET = 'replace_with_a_minimum_32_characters_secret_access';
const JWT_TRANSITION_SECRET = 'replace_with_a_minimum_32_characters_secret_transition';
const EMPLOYER_EMAIL = 'employer@zetheta.dev';
const EMPLOYER_PASSWORD = 'replace_with_strong_employer_password';

const GATEWAY_URL = 'http://localhost:4000';
const AUTH_URL = 'http://localhost:4001';
const WORKER_METRICS_URL = 'http://localhost:4010';
const ASSESSMENT_URL = 'http://localhost:3002';

const HOST_GATEWAY = 'http://host.docker.internal:4000';
const HOST_ASSESSMENT = 'http://host.docker.internal:3002';

const prisma = new PrismaClient({
  datasources: { db: { url: DATABASE_URL } },
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const services: { [key: string]: ChildProcess } = {};

function startService(name: string, command: string, args: string[], extraEnv: Record<string, string> = {}) {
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
      ...extraEnv,
    },
  });
  services[name] = child;
}

function stopAllServices() {
  for (const proc of Object.values(services)) {
    try {
      if (process.platform === 'win32' && proc.pid) {
        spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        proc.kill('SIGKILL');
      }
    } catch {
      // ignore
    }
  }
}

async function isReachable(url: string) {
  try {
    const r = await fetch(url);
    return r.status < 500;
  } catch {
    return false;
  }
}

async function waitReady() {
  const urls = [`${AUTH_URL}/auth/health`, `${GATEWAY_URL}/employer/health`, `${WORKER_METRICS_URL}/`, `${ASSESSMENT_URL}/api/questions`];
  for (let i = 0; i < 40; i++) {
    const ok = await Promise.all(urls.map(isReachable));
    if (ok.every(Boolean)) return;
    await sleep(1000);
  }
  throw new Error('Timed out waiting for services');
}

function runK6(label: string, scriptPath: string, vus: number, duration: string, envVars: Record<string, string>) {
  console.log(`\n=======================================================`);
  console.log(`K6 SCENARIO: ${label} (VUs=${vus}, duration=${duration})`);
  console.log(`=======================================================`);
  const envFlags: string[] = [];
  for (const [k, v] of Object.entries(envVars)) {
    envFlags.push('-e', `${k}=${v}`);
  }
  const args = [
    'run',
    '--rm',
    '--add-host=host.docker.internal:host-gateway',
    '-v',
    `${process.cwd()}\\load-tests:/scripts`,
    ...envFlags,
    'grafana/k6:latest',
    'run',
    '--vus',
    String(vus),
    '--duration',
    duration,
    '--summary-trend-stats=avg,min,med,max,p(90),p(95),p(99)',
    `/scripts/${scriptPath}`,
  ];
  const res = spawnSync('docker', args, { encoding: 'utf-8' });
  console.log(res.stdout || '');
  if (res.stderr) console.error(res.stderr);
  console.log(`[${label}] k6 exit code: ${res.status}`);
}

async function measureWorkerThroughput(candidateAccessToken: string, count = 20) {
  console.log(`\n=======================================================`);
  console.log(`WORKER PIPELINE THROUGHPUT TEST (${count} concurrent evaluations)`);
  console.log(`=======================================================`);

  const qRes = await fetch(`${ASSESSMENT_URL}/api/questions`, { headers: { Connection: 'close' } });
  const qData = await qRes.json();
  const answers = qData.questions.map((q: any) => ({ questionId: q.id, selectedAnswer: q.options[0].id }));

  const appIds: string[] = [];
  for (let i = 0; i < count; i++) {
    const email = `perf_${Date.now()}_${i}@zetheta.dev`;
    const regRes = await fetch(`${AUTH_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password@123', name: `Perf Candidate ${i}` }),
    });
    if (regRes.status !== 201) {
      // Bypass auth rate-limit if hit during test setup by creating directly via Prisma for benchmark setup
      const cand = await prisma.candidate.create({
        data: {
          email,
          name: `Perf Candidate ${i}`,
          passwordHash: '$2a$10$dummyhashfortestsetupxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
        },
      });
      const app = await prisma.application.create({
        data: { candidateId: cand.id, status: 'STARTED', startedAt: new Date() },
      });
      appIds.push(`${cand.id}:${app.id}`);
    } else {
      const regData = await regRes.json();
      const tRes = await fetch(`${AUTH_URL}/auth/transition-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.accessToken}` },
        body: JSON.stringify({ candidateId: regData.candidateId, sessionId: randomUUID() }),
      });
      const tData = await tRes.json();
      const vRes = await fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tData.token }),
      });
      const vData = await vRes.json();
      appIds.push(`${vData.candidateId}:${vData.applicationId}`);
    }
  }

  const startMs = Date.now();
  const submitResults = await Promise.all(
    appIds.map((pair) => {
      const [candidateId, applicationId] = pair.split(':');
      return fetch(`${ASSESSMENT_URL}/api/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId, candidateId, answers }),
      }).then((r) => r.status);
    }),
  );
  const submitDurationMs = Date.now() - startMs;
  const accepted = submitResults.filter((s) => s === 200).length;

  const targetIds = appIds.map((p) => p.split(':')[1]);
  let evaluatedCount = 0;
  for (let i = 0; i < 40; i++) {
    evaluatedCount = await prisma.application.count({
      where: { id: { in: targetIds }, status: 'EVALUATED' },
    });
    if (evaluatedCount === accepted) break;
    await sleep(250);
  }
  const totalPipelineMs = Date.now() - startMs;
  console.log(`Submitted: ${accepted}/${count} in ${submitDurationMs}ms`);
  console.log(`Evaluated: ${evaluatedCount}/${accepted} in total ${totalPipelineMs}ms (${((evaluatedCount / totalPipelineMs) * 1000).toFixed(2)} evals/sec)`);

  const workerMetrics = await (await fetch(`${WORKER_METRICS_URL}/`)).text();
  const interesting = workerMetrics
    .split('\n')
    .filter((l) => !l.startsWith('#') && (l.startsWith('evaluation_') || l.startsWith('submission_to_score_')));
  console.log('\nWorker Prometheus Metrics Snapshot:');
  console.log(interesting.join('\n'));

  const statsRes = spawnSync('docker', ['stats', '--no-stream', '--format', 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}'], {
    encoding: 'utf-8',
  });
  console.log('\nDocker Container Resource Utilization:');
  console.log(statsRes.stdout || '');
}

async function main() {
  try {
    startService('auth-service', 'node', ['services/auth-service/dist/main.js']);
    startService('api-gateway', 'node', ['services/api-gateway/dist/main.js']);
    startService('evaluation-worker', 'node', ['services/evaluation-worker/dist/main.js']);
    startService('assessment-engine', 'npx', ['next', 'start', 'apps/assessment-engine', '-p', '3002']);

    await waitReady();
    console.log('Services ready for k6 benchmarks.');

    if (process.argv.includes('--worker-only')) {
      const candLogin = await (
        await fetch(`${GATEWAY_URL}/candidate/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'candidate@zetheta.dev', password: 'Password@123' }),
        })
      ).json();
      await measureWorkerThroughput(candLogin.accessToken, 25);
      return;
    }

    // Setup benchmark credentials
    const candLogin = await (
      await fetch(`${GATEWAY_URL}/candidate/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'candidate@zetheta.dev', password: 'Password@123' }),
      })
    ).json();

    const empLogin = await (
      await fetch(`${AUTH_URL}/auth/employer/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: EMPLOYER_EMAIL, password: EMPLOYER_PASSWORD }),
      })
    ).json();

    const qRes = await fetch(`${ASSESSMENT_URL}/api/questions`, { headers: { Connection: 'close' } });
    const qData = await qRes.json();
    const answers = qData.questions.map((q: any) => ({ questionId: q.id, selectedAnswer: q.options[0].id }));

    const testApp = await prisma.application.findFirst({ where: { candidateId: candLogin.candidateId } });

    // 1. Login scenario (rate-limited auth endpoint verification at 10 VUs)
    runK6('Candidate Login (Auth Rate Limit Verification)', 'scenarios/login.js', 10, '10s', {
      GATEWAY_URL: HOST_GATEWAY,
      CANDIDATE_EMAIL: 'candidate@zetheta.dev',
      CANDIDATE_PASSWORD: 'Password@123',
    });

    // 2. Transition Token issuance (10 VUs)
    runK6('Transition Token Issuance', 'scenarios/token-issuance.js', 10, '10s', {
      GATEWAY_URL: HOST_GATEWAY,
      CANDIDATE_ID: candLogin.candidateId,
      SESSION_ID: randomUUID(),
      CANDIDATE_ACCESS_TOKEN: candLogin.accessToken,
    });

    // 3. Assessment Submission guard load test (30 VUs)
    runK6('Assessment Submission Concurrency Guard', 'scenarios/submission.js', 30, '10s', {
      ASSESSMENT_URL: HOST_ASSESSMENT,
      APPLICATION_ID: testApp?.id ?? randomUUID(),
      CANDIDATE_ID: candLogin.candidateId,
      ANSWERS_JSON: JSON.stringify(answers),
    });

    // 4. Employer Dashboard Queries across 10, 50, 100, 250 VUs
    for (const vus of [10, 50, 100, 250]) {
      runK6(`Employer Dashboard Query (${vus} VUs)`, 'scenarios/dashboard-fanout.js', vus, '10s', {
        GATEWAY_URL: HOST_GATEWAY,
        EMPLOYER_TOKEN: empLogin.accessToken,
      });
    }

    // 5. Worker Pipeline Throughput
    await measureWorkerThroughput(candLogin.accessToken, 20);
  } catch (err) {
    console.error('k6 benchmark suite error:', err);
    process.exitCode = 1;
  } finally {
    stopAllServices();
    await prisma.$disconnect();
    process.exit(process.exitCode ?? 0);
  }
}

void main();
