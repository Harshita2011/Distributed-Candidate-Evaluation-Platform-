# Security Audit

## Audit Scope

- `services/auth-service`
- `services/api-gateway`
- `services/evaluation-worker`
- `apps/assessment-engine`
- shared infra dependencies (PostgreSQL, Redis, BullMQ)

## Methodology

1. Review authentication and authorization paths.
2. Validate token handling (issuer, audience, expiry, replay protection).
3. Verify input validation and payload contract checks.
4. Inspect resilience controls that affect security boundaries (timeouts, circuit breakers, retry behavior).
5. Confirm secret handling and environment validation.
6. Review dependency risk gate and test coverage for security-critical flows.

## Controls Verified

- JWT-based auth for candidate and employer roles.
- Employer route protection enforced by auth guard in gateway.
- 60-second transition JWT with strict audience verification.
- Single-use nonce tracking and invalidation to mitigate replay.
- Submission payload contract checks (UUID format, duplicate question IDs, answer count constraints).
- Candidate-level submission rate limit.
- Security headers and rate limiting middleware in services.
- No hardcoded default secrets for required auth env vars.
- CI dependency audit gate (`pnpm audit --prod --audit-level high`).

## Findings

## High Severity

- None identified in current implementation snapshot.

## Medium Severity

- None identified in current implementation snapshot.

## Low Severity

- None identified in current implementation snapshot.

## Residual Risk

- Compromise of JWT signing secrets would bypass token assurances; operational key rotation remains critical.
- Redis availability impacts nonce and lock-based guarantees; outage handling should be monitored in production.
- Dependency security posture can change over time; audit gate should remain part of CI and release checks.

## Evidence

- Token model and replay protections: `docs/token-security.md`
- Endpoint auth boundaries: `docs/api-design.md`
- Queue and idempotency resilience controls: `docs/pipeline-design.md`
- Dependency audit gate in workflow and scripts: `README.md` + project scripts

## Recommended Ongoing Actions

1. Run secret rotation drills quarterly for JWT signing keys.
2. Add scheduled dependency update + security scan cadence.
3. Add periodic penetration testing for auth and transition-token boundaries.
