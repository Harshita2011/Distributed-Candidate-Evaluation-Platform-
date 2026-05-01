import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 20, duration: '30s' };

export default function () {
  const res = http.post(
    `${__ENV.GATEWAY_URL || 'http://localhost:4000'}/candidate/login`,
    JSON.stringify({ email: __ENV.CANDIDATE_EMAIL, password: __ENV.CANDIDATE_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'login status is 200': (r) => r.status === 200 });
  sleep(1);
}
