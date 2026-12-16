
import assert from 'node:assert/strict';
import { spawn, spawnSync, ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { io, Socket } from 'socket.io-client';
import { PrismaClient } from '@prisma/client';
import { SignJWT } from 'jose';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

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
const DASHBOARD_URL = 'http://localhost:3003';
const PORTAL_URL = 'http://localhost:3001';

const prisma = new PrismaClient({
  datasources: { db: { url: DATABASE_URL } },
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function isReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url);
    return res.status < 500;
  } catch {
    return false;
  }
}

const services: { [key: string]: ChildProcess } = {};

function startService(
  name: string,
  command: string,
  args: string[],
  cwd: string,
  extraEnv: Record<string, string> = {},
): ChildProcess {
  console.log(`[Phase3] Starting ${name}...`);
  const child = spawn(command, args, {
    cwd,
    stdio: 'pipe',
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
      PORTAL_URL,
      ...extraEnv,
    },
  });

  child.stdout?.on('data', (data) => {
    const msg = data.toString();
    if (msg.includes('listening') || msg.includes('Ready in')) {
      console.log(`[${name}] ${msg.trim()}`);
    }
  });

  child.stderr?.on('data', (data) => {
    const msg = data.toString();
    if (msg.includes('EADDRINUSE')) {
      console.error(`[${name} ERR] ${msg.trim()}`);
    }
  });

  services[name] = child;
  return child;
}

function stopService(name: string) {
  const proc = services[name];
  if (!proc) return;
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      proc.kill('SIGKILL');
    }
  } catch {
    // ignore
  }
  delete services[name];
}

function stopAllServices() {
  console.log('[Phase3] Stopping background services...');
  for (const name of Object.keys(services)) {
    stopService(name);
  }
}

process.on('SIGINT', () => {
  stopAllServices();
  process.exit(1);
});

process.on('SIGTERM', () => {
  stopAllServices();
  process.exit(1);
});

async function waitForUrl(name: string, url: string, maxAttempts = 40) {
  for (let i = 0; i < maxAttempts; i++) {
    if (await isReachable(url)) return;
    await sleep(1000);
  }
  throw new Error(`Timed out waiting for ${name} at ${url}`);
}

async function waitForServicesReady() {
  console.log('[Phase3] Awaiting service health readiness...');
  const healthChecks = [
    { name: 'auth-service', url: `${AUTH_URL}/auth/health` },
    { name: 'api-gateway', url: `${GATEWAY_URL}/employer/health` },
    { name: 'evaluation-worker', url: `${WORKER_METRICS_URL}/` },
    { name: 'assessment-engine', url: `${ASSESSMENT_URL}/api/questions` },
    { name: 'employer-dashboard', url: `${DASHBOARD_URL}` },
    { name: 'candidate-portal', url: `${PORTAL_URL}` },
  ];

  const maxAttempts = 45;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const results = await Promise.all(
      healthChecks.map(async (hc) => ({
        name: hc.name,
        ok: await isReachable(hc.url),
      })),
    );

    const pending = results.filter((r) => !r.ok);
    if (pending.length === 0) {
      console.log('✔ All 6 microservices and frontends are healthy and reachable!');
      return;
    }

    if (attempt % 5 === 0 || attempt === 1) {
      console.log(
        `[Phase3] Waiting for services (attempt ${attempt}/${maxAttempts}). Pending: ${pending.map((p) => p.name).join(', ')}`,
      );
    }
    await sleep(1500);
  }

  throw new Error('Timed out waiting for microservices to become ready.');
}

// ---------------------------------------------------------
// STEP 2: FULL CANDIDATE JOURNEY
// ---------------------------------------------------------
async function runFullCandidateJourney() {
  console.log('\n========================================');
  console.log('STEP 2: FULL CANDIDATE JOURNEY');
  console.log('========================================');

  const unique = Date.now();
  const email = `journey_${unique}@zetheta.dev`;
  const password = 'Password@123';
  const name = 'Alex Taylor';

  console.log('1. Registering candidate...');
  const regRes = await fetch(`${GATEWAY_URL}/candidate/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name }),
  });
  const regData = await regRes.json();
  assert.equal(regRes.status, 201, `Candidate registration failed: ${JSON.stringify(regData)}`);
  assert.ok(regData.candidateId, 'Missing candidateId');
  assert.ok(regData.accessToken, 'Missing accessToken');
  console.log('   ✔ Candidate registered:', { candidateId: regData.candidateId });

  console.log('2. Verifying invalid password rejection...');
  const invalidLoginRes = await fetch(`${GATEWAY_URL}/candidate/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'WrongPassword!123' }),
  });
  assert.equal(invalidLoginRes.status, 401);
  console.log('   ✔ Invalid credentials rejected (401)');

  console.log('3. Logging in candidate with valid credentials...');
  const loginRes = await fetch(`${GATEWAY_URL}/candidate/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const loginData = await loginRes.json();
  assert.equal(loginRes.status, 200, `Login failed: ${JSON.stringify(loginData)}`);
  assert.ok(loginData.accessToken, 'Missing accessToken');
  const candidateAccessToken = loginData.accessToken;
  console.log('   ✔ Login successful');

  console.log('4. Requesting secure assessment transition token...');
  const sessionId = randomUUID();
  const transitionRes = await fetch(`${GATEWAY_URL}/candidate/transition-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${candidateAccessToken}`,
    },
    body: JSON.stringify({ candidateId: regData.candidateId, sessionId }),
  });
  const transitionData = await transitionRes.json();
  assert.equal(transitionRes.status, 201, `Transition token issuance failed: ${JSON.stringify(transitionData)}`);
  assert.ok(transitionData.token, 'Missing transition token');
  console.log('   ✔ Transition token issued');

  console.log('5. Verifying transition token with Assessment Engine...');
  const verifyRes = await fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: transitionData.token }),
  });
  const verifyData = await verifyRes.json();
  assert.equal(verifyRes.status, 200, `Token verification failed: ${JSON.stringify(verifyData)}`);
  assert.ok(verifyData.applicationId, 'Missing applicationId');
  console.log('   ✔ Transition verified. Application ID:', verifyData.applicationId);

  console.log('6. Connecting employer Socket.IO listener for real-time notifications...');
  const employerLoginRes = await fetch(`${AUTH_URL}/auth/employer/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMPLOYER_EMAIL, password: EMPLOYER_PASSWORD }),
  });
  const employerLoginData = await employerLoginRes.json();
  assert.equal(employerLoginRes.status, 200, `Employer login failed: ${JSON.stringify(employerLoginData)}`);
  const employerToken = employerLoginData.accessToken;

  let completedEventPayload: any = null;
  let statusEventPayload: any = null;
  const socket: Socket = io(`${GATEWAY_URL}/events`, {
    auth: { token: employerToken },
    transports: ['websocket'],
  });

  socket.on('evaluation_completed', (payload) => {
    if (payload.applicationId === verifyData.applicationId) {
      completedEventPayload = payload;
    }
  });

  socket.on('candidate_status_changed', (payload) => {
    if (payload.applicationId === verifyData.applicationId && payload.status === 'EVALUATED') {
      statusEventPayload = payload;
    }
  });

  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
    socket.on('connect', () => {
      clearTimeout(t);
      resolve();
    });
    socket.on('connect_error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });
  console.log('   ✔ Employer socket connected to /events gateway');

  try {
    console.log('7. Retrieving seeded questions...');
    const questionsRes = await fetch(`${ASSESSMENT_URL}/api/questions`);
    const questionsData = await questionsRes.json();
    assert.equal(questionsRes.status, 200, 'Questions endpoint failed');
    const questions = questionsData.questions as Array<{ id: string; questionText: string; options: Array<{ id: string }> }>;
    assert.ok(questions.length >= 3, `Expected >= 3 questions, got ${questions.length}`);
    console.log(`   ✔ Retrieved ${questions.length} questions`);

    // Deterministic scoring: fetch ground-truth from DB for assertion only
    const dbQuestions = await prisma.question.findMany();
    const answerById = new Map(dbQuestions.map((q) => [q.id, q.correctAnswer]));
    const answers = questions.map((q) => ({
      questionId: q.id,
      selectedAnswer: answerById.get(q.id) ?? q.options[0].id,
    }));

    console.log('8. Submitting deterministic correct answers...');
    const submitRes = await fetch(`${ASSESSMENT_URL}/api/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationId: verifyData.applicationId,
        candidateId: verifyData.candidateId,
        answers,
      }),
    });
    const submitData = await submitRes.json();
    assert.equal(submitRes.status, 200, `Submission failed: ${JSON.stringify(submitData)}`);
    assert.equal(submitData.queued, true);
    console.log('   ✔ Submission stored and queued:', submitData);

    console.log('9. Verifying worker processing, DB score, and Socket.IO delivery...');
    let applicationRecord: any = null;
    for (let i = 0; i < 30; i++) {
      await sleep(500);
      applicationRecord = await prisma.application.findUnique({
        where: { id: verifyData.applicationId },
        include: { candidate: true, score: true, responses: true },
      });
      if (applicationRecord?.status === 'EVALUATED' && completedEventPayload && statusEventPayload) {
        break;
      }
    }

    assert.equal(applicationRecord?.status, 'EVALUATED', 'Application status did not reach EVALUATED');
    assert.equal(applicationRecord?.responses.length, questions.length, 'Submitted responses count mismatch');
    assert.ok(applicationRecord?.score, 'Score record missing');
    assert.equal(applicationRecord.score.score, questions.length, 'Deterministic score mismatch');
    assert.equal(applicationRecord.score.percentage, 100, 'Deterministic percentage mismatch');
    assert.ok(completedEventPayload, 'Socket.IO evaluation_completed event was not received');
    assert.equal(completedEventPayload.score, questions.length);
    assert.ok(statusEventPayload, 'Socket.IO candidate_status_changed (EVALUATED) event was not received');
    console.log(`   ✔ Evaluated score=${applicationRecord.score.score}/${questions.length} (${applicationRecord.score.percentage}%) + Socket.IO events verified`);

    console.log('10. Verifying Employer REST API returns updated candidate result...');
    const employerCandidateRes = await fetch(`${GATEWAY_URL}/employer/candidates?search=${encodeURIComponent(email)}`, {
      headers: { Authorization: `Bearer ${employerToken}` },
    });
    const candidatesPayload = (await employerCandidateRes.json()) as Array<any>;
    assert.equal(employerCandidateRes.status, 200, 'Failed to fetch employer candidates');
    const matchedCandidate = candidatesPayload.find((c) => c.candidateId === verifyData.candidateId);
    assert.ok(matchedCandidate, 'Candidate not found in employer candidate list');
    assert.equal(matchedCandidate.status, 'EVALUATED');
    assert.equal(matchedCandidate.score, questions.length);
    assert.equal(matchedCandidate.percentage, 100);
    console.log('   ✔ Candidate visible on Employer API with score:', matchedCandidate.score, `(${matchedCandidate.percentage}%)`);
  } finally {
    socket.disconnect();
  }
  console.log('✔ STEP 2: FULL CANDIDATE JOURNEY PASSED!\n');
  return { candidateId: verifyData.candidateId, applicationId: verifyData.applicationId, employerToken };
}

// ---------------------------------------------------------
// STEP 3: NEGATIVE SCENARIO TESTS
// ---------------------------------------------------------
async function runNegativeScenarios(context: { candidateId: string; applicationId: string; employerToken: string }) {
  console.log('========================================');
  console.log('STEP 3: NEGATIVE SCENARIO TESTS');
  console.log('========================================');

  // 1. Duplicate registration
  const dupRes = await fetch(`${GATEWAY_URL}/candidate/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'candidate@zetheta.dev', password: 'Password@123', name: 'Duplicate' }),
  });
  assert.equal(dupRes.status, 409, `Expected 409 Conflict, got ${dupRes.status}`);
  console.log('   ✔ Duplicate candidate registration rejected (409)');

  // 2. Incorrect password
  const badLoginRes = await fetch(`${GATEWAY_URL}/candidate/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'candidate@zetheta.dev', password: 'WrongPassword999!' }),
  });
  assert.equal(badLoginRes.status, 401, `Expected 401 Unauthorized, got ${badLoginRes.status}`);
  console.log('   ✔ Incorrect password rejected (401)');

  // 3. Missing authentication
  const noAuthRes = await fetch(`${GATEWAY_URL}/employer/candidates`);
  assert.equal(noAuthRes.status, 401, `Expected 401, got ${noAuthRes.status}`);
  console.log('   ✔ Missing authentication rejected (401)');

  // 4. Candidate accessing employer routes
  const candLoginRes = await fetch(`${GATEWAY_URL}/candidate/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'candidate@zetheta.dev', password: 'Password@123' }),
  });
  const candLogin = await candLoginRes.json();
  assert.equal(candLoginRes.status, 200);
  const candToken = candLogin.accessToken;

  const forbiddenRes = await fetch(`${GATEWAY_URL}/employer/candidates`, {
    headers: { Authorization: `Bearer ${candToken}` },
  });
  const forbiddenBody = await forbiddenRes.json();
  assert.ok([401, 403].includes(forbiddenRes.status), `Expected 401/403, got ${forbiddenRes.status}`);
  assert.equal(forbiddenBody.message, 'Employer role required');
  console.log(`   ✔ Candidate denied employer route access (${forbiddenRes.status}: ${forbiddenBody.message})`);

  // 5. Expired transition token & wrong audience transition token
  const expiredJwt = await new SignJWT({
    candidateId: candLogin.candidateId,
    sessionId: randomUUID(),
    nonce: randomUUID(),
    type: 'transition',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('zetheta-auth')
    .setAudience('assessment-engine')
    .setIssuedAt(Math.floor(Date.now() / 1000) - 120)
    .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(new TextEncoder().encode(JWT_TRANSITION_SECRET));

  const expiredRes = await fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: expiredJwt }),
  });
  assert.equal(expiredRes.status, 401, `Expected 401 for expired token, got ${expiredRes.status}`);
  console.log('   ✔ Expired transition token rejected (401)');

  const wrongAudJwt = await new SignJWT({
    candidateId: candLogin.candidateId,
    sessionId: randomUUID(),
    nonce: randomUUID(),
    type: 'transition',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('zetheta-auth')
    .setAudience('wrong-audience')
    .setIssuedAt()
    .setExpirationTime('1m')
    .sign(new TextEncoder().encode(JWT_TRANSITION_SECRET));

  const wrongAudRes = await fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: wrongAudJwt }),
  });
  assert.equal(wrongAudRes.status, 401, `Expected 401 for wrong audience token, got ${wrongAudRes.status}`);
  console.log('   ✔ Wrong JWT audience transition token rejected (401)');

  // 6. Replayed transition token
  const transRes = await fetch(`${GATEWAY_URL}/candidate/transition-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${candToken}`,
    },
    body: JSON.stringify({ candidateId: candLogin.candidateId, sessionId: randomUUID() }),
  });
  const transData = await transRes.json();
  const v1 = await fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: transData.token }),
  });
  assert.equal(v1.status, 200);
  const v2 = await fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: transData.token }),
  });
  assert.equal(v2.status, 401, `Expected 401 for replayed token, got ${v2.status}`);
  console.log('   ✔ Replayed transition token rejected (401)');

  // 7. Invalid application ID & Candidate/application identity mismatch
  const questionsRes = await fetch(`${ASSESSMENT_URL}/api/questions`);
  const questionsData = await questionsRes.json();
  const answers = questionsData.questions.map((q: any) => ({
    questionId: q.id,
    selectedAnswer: q.options[0].id,
  }));

  const invalidAppRes = await fetch(`${ASSESSMENT_URL}/api/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: randomUUID(),
      candidateId: context.candidateId,
      answers,
    }),
  });
  assert.equal(invalidAppRes.status, 409, `Expected 409 for non-existent applicationId, got ${invalidAppRes.status}`);
  console.log('   ✔ Non-existent application ID rejected (409)');

  // 8. Candidate / application identity mismatch (using sample candidate's STARTED application with context candidateId)
  const v1Data = await v1.json();
  const mismatchRes = await fetch(`${ASSESSMENT_URL}/api/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: v1Data.applicationId,
      candidateId: context.candidateId, // wrong candidateId!
      answers,
    }),
  });
  assert.equal(mismatchRes.status, 409, `Expected 409 for candidate/application mismatch, got ${mismatchRes.status}`);
  console.log('   ✔ Candidate/application identity mismatch rejected (409)');

  // 9. Duplicate submission
  const dupSubmitRes = await fetch(`${ASSESSMENT_URL}/api/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: context.applicationId,
      candidateId: context.candidateId,
      answers,
    }),
  });
  assert.equal(dupSubmitRes.status, 409, `Expected 409 for duplicate submission, got ${dupSubmitRes.status}`);
  console.log('   ✔ Duplicate submission rejected (409)');

  // 10. Missing answers & malformed payload
  const missingAnsRes = await fetch(`${ASSESSMENT_URL}/api/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: context.applicationId,
      candidateId: context.candidateId,
      answers: [],
    }),
  });
  assert.equal(missingAnsRes.status, 400);

  const malformedRes = await fetch(`${ASSESSMENT_URL}/api/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: 'not-a-uuid',
      candidateId: 'also-invalid',
      answers: answers,
    }),
  });
  assert.equal(malformedRes.status, 400);
  console.log('   ✔ Missing answers & malformed payload rejected (400)');

  // 11. Invalid Socket.IO event authorization
  await new Promise<void>((resolve, reject) => {
    const badSocket = io(`${GATEWAY_URL}/events`, {
      auth: { token: candToken }, // candidate role, not employer
      transports: ['websocket'],
      reconnection: false,
    });
    const timer = setTimeout(() => {
      badSocket.close();
      reject(new Error('Expected Socket.IO rejection for candidate token'));
    }, 4000);
    badSocket.on('connect', () => {
      clearTimeout(timer);
      badSocket.close();
      reject(new Error('Candidate socket should NOT be allowed to connect!'));
    });
    badSocket.on('connect_error', (err) => {
      clearTimeout(timer);
      assert.ok(err.message.includes('Employer') || err.message.includes('Unauthorized') || err.message.length > 0);
      badSocket.close();
      resolve();
    });
  });
  console.log('   ✔ Invalid Socket.IO authorization (candidate token) rejected');

  console.log('✔ STEP 3: ALL NEGATIVE SCENARIOS PASSED!\n');
}

// ---------------------------------------------------------
// STEP 4: CONCURRENCY AND IDEMPOTENCY
// ---------------------------------------------------------
async function runConcurrencyAndIdempotency() {
  console.log('========================================');
  console.log('STEP 4: CONCURRENCY AND IDEMPOTENCY');
  console.log('========================================');

  const unique = Date.now();
  const email = `concurrent_${unique}@zetheta.dev`;
  const regRes = await fetch(`${GATEWAY_URL}/candidate/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password@123', name: 'Concurrent Tester' }),
  });
  const regData = await regRes.json();
  const transRes = await fetch(`${GATEWAY_URL}/candidate/transition-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.accessToken}`,
    },
    body: JSON.stringify({ candidateId: regData.candidateId, sessionId: randomUUID() }),
  });
  const transData = await transRes.json();

  // 1. Concurrent transition verification (5 simultaneous verify calls for SAME token)
  console.log('1. Racing 5 simultaneous verify-transition calls for a single transition token...');
  const verifyRace = await Promise.all(
    Array.from({ length: 5 }, () =>
      fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: transData.token }),
      }).then(async (r) => ({ status: r.status, body: await r.json() })),
    ),
  );
  const vOk = verifyRace.filter((r) => r.status === 200);
  const vFail = verifyRace.filter((r) => r.status === 401);
  assert.equal(vOk.length, 1, `Expected 1 winning verify, got ${vOk.length}`);
  assert.equal(vFail.length, 4, `Expected 4 rejected replays, got ${vFail.length}`);
  const verifyData = vOk[0].body;
  console.log('   ✔ Atomic Redis Lua script allowed strictly 1 transition verification and rejected 4');

  // 2. Concurrent assessment submissions
  const questionsRes = await fetch(`${ASSESSMENT_URL}/api/questions`);
  const questionsData = await questionsRes.json();
  const answers = questionsData.questions.map((q: any) => ({
    questionId: q.id,
    selectedAnswer: q.options[0].id,
  }));

  console.log('2. Racing 5 simultaneous submissions for the same application...');
  const submitRace = await Promise.all(
    Array.from({ length: 5 }, () =>
      fetch(`${ASSESSMENT_URL}/api/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: verifyData.applicationId,
          candidateId: verifyData.candidateId,
          answers,
        }),
      }).then(async (r) => ({ status: r.status, body: await r.json() })),
    ),
  );
  const sOk = submitRace.filter((r) => r.status === 200);
  const sRejected = submitRace.filter((r) => r.status === 409 || r.status === 429);
  assert.equal(sOk.length, 1, `Expected 1 winning submission, got ${sOk.length}`);
  assert.equal(sRejected.length, 4, `Expected 4 rejected submissions, got ${sRejected.length}`);
  console.log('   ✔ Redis lock + DB atomic guard allowed strictly 1 submission');

  // 3. Two worker instances + duplicate BullMQ queue jobs
  console.log('3. Spawning second evaluation-worker instance and injecting duplicate queue jobs...');
  startService('evaluation-worker-2', 'node', ['services/evaluation-worker/dist/main.js'], process.cwd(), {
    WORKER_METRICS_PORT: '4011',
  });
  await waitForUrl('evaluation-worker-2', 'http://localhost:4011/');

  const redisConn = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  const queue = new Queue('evaluation-queue', { connection: redisConn });
  const submissionId = sOk[0].body.submissionId;

  await Promise.all([
    queue.add('evaluation.requested', {
      type: 'evaluation.requested',
      submissionId,
      applicationId: verifyData.applicationId,
      candidateId: verifyData.candidateId,
      idempotencyKey: `${verifyData.applicationId}:dup1`,
      attempt: 0,
      requestedAt: new Date().toISOString(),
    }),
    queue.add('evaluation.requested', {
      type: 'evaluation.requested',
      submissionId,
      applicationId: verifyData.applicationId,
      candidateId: verifyData.candidateId,
      idempotencyKey: `${verifyData.applicationId}:dup2`,
      attempt: 0,
      requestedAt: new Date().toISOString(),
    }),
  ]);

  let evaluated = false;
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    const app = await prisma.application.findUnique({
      where: { id: verifyData.applicationId },
      include: { score: true },
    });
    if (app?.status === 'EVALUATED' && app.score) {
      evaluated = true;
      break;
    }
  }
  assert.ok(evaluated, 'Concurrent worker processing did not complete');

  const scoreCount = await prisma.score.count({ where: { applicationId: verifyData.applicationId } });
  assert.equal(scoreCount, 1, `Expected strictly 1 score row, found ${scoreCount}`);
  const dlqCount = await prisma.failedEvaluationJob.count({ where: { applicationId: verifyData.applicationId } });
  assert.equal(dlqCount, 0, `Expected 0 terminal DLQ rows, found ${dlqCount}`);
  console.log('   ✔ Dual-worker duplicate job processing produced strictly 1 Score row and 0 DLQ errors');

  await queue.close();
  await redisConn.quit();
  stopService('evaluation-worker-2');

  console.log('✔ STEP 4: CONCURRENCY AND IDEMPOTENCY PASSED!\n');
}

// ---------------------------------------------------------
// STEP 5: FAULT INJECTION & RECOVERY
// ---------------------------------------------------------
async function runFaultInjection(employerToken: string) {
  console.log('========================================');
  console.log('STEP 5: FAULT INJECTION & RECOVERY');
  console.log('========================================');

  // 1. Kill worker while job pending, then restart worker
  console.log('1. Stopping evaluation-worker before submission, enqueuing job, then restarting worker...');
  stopService('evaluation-worker');
  await sleep(1000);

  const unique = Date.now();
  const regRes = await fetch(`${GATEWAY_URL}/candidate/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `fault_${unique}@zetheta.dev`, password: 'Password@123', name: 'Fault Recovery' }),
  });
  const regData = await regRes.json();
  const transRes = await fetch(`${GATEWAY_URL}/candidate/transition-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.accessToken}` },
    body: JSON.stringify({ candidateId: regData.candidateId, sessionId: randomUUID() }),
  });
  const transData = await transRes.json();
  const verifyRes = await fetch(`${ASSESSMENT_URL}/api/verify-transition`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: transData.token }),
  });
  const verifyData = await verifyRes.json();
  const qRes = await fetch(`${ASSESSMENT_URL}/api/questions`);
  const qData = await qRes.json();
  const submitRes = await fetch(`${ASSESSMENT_URL}/api/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicationId: verifyData.applicationId,
      candidateId: verifyData.candidateId,
      answers: qData.questions.map((q: any) => ({ questionId: q.id, selectedAnswer: q.options[0].id })),
    }),
  });
  assert.equal(submitRes.status, 200);

  // Confirm status is SUBMITTED while worker is offline
  const midApp = await prisma.application.findUnique({ where: { id: verifyData.applicationId } });
  assert.equal(midApp?.status, 'SUBMITTED');
  console.log('   ✔ Submission persisted (status=SUBMITTED) while worker offline');

  startService('evaluation-worker', 'node', ['services/evaluation-worker/dist/main.js'], process.cwd());
  await waitForUrl('evaluation-worker', `${WORKER_METRICS_URL}/`);

  let recoveredApp: any = null;
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    recoveredApp = await prisma.application.findUnique({
      where: { id: verifyData.applicationId },
      include: { score: true },
    });
    if (recoveredApp?.status === 'EVALUATED') break;
  }
  assert.equal(recoveredApp?.status, 'EVALUATED', 'Pending job did not evaluate after worker restart');
  console.log('   ✔ Pending job recovered and evaluated after worker restart');

  // 2. Temporary Redis outage
  console.log('2. Injecting temporary Redis outage (docker-compose stop/start redis)...');
  spawnSync('docker-compose', ['stop', 'redis'], { stdio: 'pipe' });
  await sleep(1500);
  spawnSync('docker-compose', ['start', 'redis'], { stdio: 'pipe' });
  await sleep(3000);
  const authHealthAfterRedis = await fetch(`${AUTH_URL}/auth/health`);
  assert.equal(authHealthAfterRedis.status, 200);
  console.log('   ✔ Services survived Redis interruption and reconnected');

  // 3. Temporary PostgreSQL outage
  console.log('3. Injecting temporary PostgreSQL outage (docker-compose stop/start postgres)...');
  spawnSync('docker-compose', ['stop', 'postgres'], { stdio: 'pipe' });
  await sleep(1500);
  const dbDownRes = await fetch(`${GATEWAY_URL}/employer/candidates`, {
    headers: { Authorization: `Bearer ${employerToken}` },
  });
  assert.ok(dbDownRes.status >= 500, `Expected 5xx during DB outage, got ${dbDownRes.status}`);
  spawnSync('docker-compose', ['start', 'postgres'], { stdio: 'pipe' });
  let dbRecovered = false;
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const probe = await fetch(`${GATEWAY_URL}/employer/candidates`, {
      headers: { Authorization: `Bearer ${employerToken}` },
    });
    if (probe.status === 200) {
      dbRecovered = true;
      break;
    }
  }
  assert.ok(dbRecovered, 'Employer query did not recover after Postgres restart');
  console.log('   ✔ Database outage handled safely (5xx) and recovered cleanly after Postgres restart');

  // 4. API Gateway restart & Socket.IO reconnection
  console.log('4. Restarting API Gateway and verifying Socket.IO client reconnects...');
  const socket = io(`${GATEWAY_URL}/events`, {
    auth: { token: employerToken },
    transports: ['websocket'],
    reconnectionDelay: 300,
    reconnectionDelayMax: 1000,
  });
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()));

  let disconnected = false;
  socket.on('disconnect', () => {
    disconnected = true;
  });

  stopService('api-gateway');
  await sleep(1500);
  startService('api-gateway', 'node', ['services/api-gateway/dist/main.js'], process.cwd());
  await waitForUrl('api-gateway', `${GATEWAY_URL}/employer/health`);

  await new Promise<void>((resolve, reject) => {
    if (socket.connected) return resolve();
    const t = setTimeout(() => reject(new Error('Socket failed to reconnect after gateway restart')), 15000);
    socket.on('connect', () => {
      clearTimeout(t);
      resolve();
    });
  });
  assert.ok(disconnected, 'Socket did not observe gateway disconnect');
  socket.disconnect();
  console.log('   ✔ Socket.IO client reconnected automatically after API Gateway restart');

  console.log('✔ STEP 5: FAULT INJECTION & RECOVERY PASSED!\n');
}

// ---------------------------------------------------------
// STEP 7: OBSERVABILITY VALIDATION
// ---------------------------------------------------------
async function runObservabilityValidation() {
  console.log('========================================');
  console.log('STEP 7: OBSERVABILITY & METRICS VALIDATION');
  console.log('========================================');

  const authMetricsRes = await fetch(`${AUTH_URL}/metrics`);
  assert.equal(authMetricsRes.status, 200);
  const authMetrics = await authMetricsRes.text();
  assert.ok(authMetrics.includes('auth_transition_token_issued_total'));
  assert.ok(authMetrics.includes('auth_transition_token_verify_failure_total'));
  console.log('   ✔ Auth Service metrics verified');

  const gatewayMetricsRes = await fetch(`${GATEWAY_URL}/metrics`);
  assert.equal(gatewayMetricsRes.status, 200);
  const gatewayMetrics = await gatewayMetricsRes.text();
  assert.ok(gatewayMetrics.includes('process_cpu_user_seconds_total'));
  console.log('   ✔ API Gateway metrics verified');

  const workerMetricsRes = await fetch(`${WORKER_METRICS_URL}/`);
  assert.equal(workerMetricsRes.status, 200);
  const workerMetrics = await workerMetricsRes.text();
  assert.ok(workerMetrics.includes('evaluation_worker_success_total'));
  assert.ok(workerMetrics.includes('evaluation_worker_duration_seconds'));
  assert.ok(workerMetrics.includes('evaluation_queue_lag_jobs'));
  assert.ok(workerMetrics.includes('evaluation_success_rate'));
  console.log('   ✔ Evaluation Worker metrics verified');

  const promReady = await fetch('http://localhost:9090/-/ready');
  assert.equal(promReady.status, 200);
  const promRules = await (await fetch('http://localhost:9090/api/v1/rules')).json();
  assert.equal(promRules.data.groups.length, 1, 'Expected zetheta-reliability alert rule group');
  assert.equal(promRules.data.groups[0].rules.length, 4, 'Expected 4 Prometheus alert rules');
  console.log('   ✔ Prometheus server & 4 alert rules verified');

  const grafanaHealth = await fetch('http://localhost:3004/api/health');
  assert.equal(grafanaHealth.status, 200);
  const dsRes = await fetch('http://localhost:3004/api/datasources', {
    headers: { Authorization: `Basic ${Buffer.from('admin:admin').toString('base64')}` },
  });
  assert.equal(dsRes.status, 200);
  const datasources = (await dsRes.json()) as Array<{ name: string; type: string }>;
  assert.ok(datasources.some((d) => d.type === 'prometheus'), 'Missing Prometheus datasource in Grafana');
  console.log('   ✔ Grafana health & Prometheus datasource verified');

  console.log('✔ STEP 7: OBSERVABILITY VALIDATION PASSED!\n');
}

async function main() {
  console.log('================================================================');
  console.log('  PHASE 3: END-TO-END, NEGATIVE, CONCURRENCY & FAULT QA SUITE   ');
  console.log('================================================================');

  try {
    startService('auth-service', 'node', ['services/auth-service/dist/main.js'], process.cwd());
    startService('api-gateway', 'node', ['services/api-gateway/dist/main.js'], process.cwd());
    startService('evaluation-worker', 'node', ['services/evaluation-worker/dist/main.js'], process.cwd());
    startService('assessment-engine', 'npx', ['next', 'start', 'apps/assessment-engine', '-p', '3002'], process.cwd(), {
      AUTH_SERVICE_URL: AUTH_URL,
    });
    startService('employer-dashboard', 'npx', ['next', 'start', 'apps/employer-dashboard', '-p', '3003'], process.cwd());
    startService('candidate-portal', 'npx', ['next', 'start', 'apps/candidate-portal', '-p', '3001'], process.cwd());

    await waitForServicesReady();

    const context = await runFullCandidateJourney();
    await runNegativeScenarios(context);
    await runConcurrencyAndIdempotency();
    await runFaultInjection(context.employerToken);
    await runObservabilityValidation();

    console.log('================================================================');
    console.log('🎉 PHASE 3 BACKEND & INTEGRATION QA COMPLETED WITH 100% PASS!');
    console.log('================================================================');
  } catch (err) {
    console.error('❌ PHASE 3 FAILED:', err);
    process.exitCode = 1;
  } finally {
    stopAllServices();
    await prisma.$disconnect();
    process.exit(process.exitCode ?? 0);
  }
}

void main();
