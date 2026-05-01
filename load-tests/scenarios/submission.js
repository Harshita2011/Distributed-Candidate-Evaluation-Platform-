import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 30, duration: '45s' };

export default function () {
  const payload = JSON.stringify({
    applicationId: __ENV.APPLICATION_ID,
    candidateId: __ENV.CANDIDATE_ID,
    answers: JSON.parse(__ENV.ANSWERS_JSON || '[]'),
  });
  const res = http.post(`${__ENV.ASSESSMENT_URL || 'http://localhost:3002'}/api/submit`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });
  check(res, {
    'submit status is accepted or guarded': (r) => [200, 409, 429].includes(r.status),
  });
  sleep(1);
}
