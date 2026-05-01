import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 40, duration: '30s' };

export default function () {
  const res = http.get(`${__ENV.GATEWAY_URL || 'http://localhost:4000'}/employer/candidates`, {
    headers: { Authorization: `Bearer ${__ENV.EMPLOYER_TOKEN || ''}` },
  });
  check(res, { 'dashboard status < 500': (r) => r.status < 500 });
  sleep(1);
}
