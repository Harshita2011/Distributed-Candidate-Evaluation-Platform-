import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:4000';
const assessment = process.env.E2E_ASSESSMENT_URL ?? 'http://localhost:3002';
const autoStart = process.env.E2E_AUTO_START !== 'false';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function isReachable(url: string): Promise<boolean> {
  try {
    const response = await fetch(url);
    return response.ok;
  } catch {
    return false;
  }
}

function runDockerCompose(args: string[]) {
  const result = spawnSync('docker', ['compose', ...args], { stdio: 'inherit', shell: true });
  return result.status === 0;
}

async function ensureInfraReady() {
  const gatewayHealth = `${gateway}/employer/health`;
  const assessmentHealth = assessment;

  if ((await isReachable(gatewayHealth)) && (await isReachable(assessmentHealth))) return;

  if (!autoStart) {
    throw new Error(
      `E2E prerequisites not reachable. Start services first (docker compose up --build) or set E2E_AUTO_START=true.`,
    );
  }

  const dockerAvailable = spawnSync('docker', ['info'], { stdio: 'ignore', shell: true }).status === 0;
  if (!dockerAvailable) {
    throw new Error(
      `Docker daemon is not running. Start Docker Desktop/Engine, then rerun pnpm test:e2e.`,
    );
  }

  const started = runDockerCompose([
    'up',
    '-d',
    'postgres',
    'redis',
    'migrate',
    'auth-service',
    'api-gateway',
    'assessment-engine',
  ]);

  assert.equal(started, true, 'failed to start required docker compose services');

  const maxAttempts = 45;
  for (let i = 0; i < maxAttempts; i += 1) {
    if ((await isReachable(gatewayHealth)) && (await isReachable(assessmentHealth))) return;
    await sleep(2000);
  }

  throw new Error(
    'Timed out waiting for E2E services to become healthy. Check docker compose logs for api-gateway/auth-service/assessment-engine.',
  );
}

const run = async () => {
  await ensureInfraReady();

  const unique = Date.now();
  const email = `candidate+${unique}@zetheta.dev`;
  const password = 'Password@123';
  const name = 'E2E Candidate';

  const registerRes = await fetch(`${gateway}/candidate/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, name }),
  });
  const register = await registerRes.json();
  assert.equal(registerRes.ok, true, `register failed: ${JSON.stringify(register)}`);

  const sessionId = randomUUID();
  const transitionRes = await fetch(`${gateway}/candidate/transition-token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${register.accessToken}`,
    },
    body: JSON.stringify({ candidateId: register.candidateId, sessionId }),
  });
  const transition = await transitionRes.json();
  assert.equal(transitionRes.ok, true, `transition failed: ${JSON.stringify(transition)}`);

  const verifyRes = await fetch(`${assessment}/api/verify-transition`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: transition.token }),
  });
  const verify = await verifyRes.json();
  assert.equal(verifyRes.ok, true, `verify failed: ${JSON.stringify(verify)}`);

  const questionsRes = await fetch(`${assessment}/api/questions`);
  const questionsPayload = await questionsRes.json();
  assert.equal(questionsRes.ok, true, 'questions endpoint failed');
  const questions = questionsPayload.questions as Array<{ id: string; options: Array<{ id: string }> }>;
  assert.ok(questions.length > 0, 'no questions seeded');

  // Use backend-provided question set dynamically to satisfy exact count validation.
  const answers = questions.map((q) => ({
    questionId: q.id,
    selectedAnswer: q.options[0].id,
  }));
  const submitRes = await fetch(`${assessment}/api/submit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      applicationId: verify.applicationId,
      candidateId: verify.candidateId,
      answers,
    }),
  });
  const submit = await submitRes.json();
  assert.equal(submitRes.ok, true, `submit failed: ${JSON.stringify(submit)}`);

  console.log('E2E candidate flow passed', { candidateId: verify.candidateId, applicationId: verify.applicationId });
};

void run().catch((error) => {
  console.error(error);
  process.exit(1);
});
