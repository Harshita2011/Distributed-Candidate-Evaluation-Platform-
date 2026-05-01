import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 10, duration: '30s' };

export default function () {
  const res = http.post(
    `${__ENV.GATEWAY_URL || 'http://localhost:4000'}/candidate/transition-token`,
    JSON.stringify({
      candidateId: __ENV.CANDIDATE_ID,
      sessionId: __ENV.SESSION_ID,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${__ENV.CANDIDATE_ACCESS_TOKEN || ''}`,
      },
    },
  );
  check(res, { 'token issuance status < 500': (r) => r.status < 500 });
  sleep(1);
}
