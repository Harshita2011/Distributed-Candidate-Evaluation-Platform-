import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const gateway = process.env.E2E_GATEWAY_URL ?? 'http://localhost:4000';
const assessment = process.env.E2E_ASSESSMENT_URL ?? 'http://localhost:3002';

const run = async () => {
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

  const answers = questions.map((q) => ({ questionId: q.id, selectedAnswer: q.options[0].id }));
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
