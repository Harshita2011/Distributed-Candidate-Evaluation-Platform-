# Retrospective

## What Improved

- Added enterprise-grade upstream protection with auth circuit breaker and request timeout controls.
- Implemented graceful shutdown behavior across NestJS services and evaluation worker.
- Promoted failed-job handling from fallback retry to formal DLQ + replay operations.
- Hardened submission integrity checks and candidate-level rate limiting.
- Added scheduled cleanup for security and reliability artifacts (nonces, locks, dedupe keys, retention).
- Expanded quality guardrails with contract tests, chaos scenarios, and k6 load baselines.
- Added reliability observability: queue lag, replay metrics, success %, submission-to-score latency, and alerts.

## Residual Risks

- Replay operations are currently app-level and should be expanded with role-scoped audit logging for regulated environments.
- Redis key-scan cleanup can be optimized further (prefix iteration with scan cursor and bounded batch size).
- Full black-box chaos (container kill, network partitions) should be executed regularly in a staging environment.

## Next Iterations

- Add auto-remediation playbooks tied to alert severity.
- Add error-budget burn-rate alerts and rollout gating.
- Introduce canary deployments and progressive traffic shifting per service.
