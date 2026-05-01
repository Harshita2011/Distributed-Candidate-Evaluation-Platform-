# Testing

## Automated Suites

- Unit/security:
  - auth transition security tests (expiry/replay/nonce invalidation)
  - auth DTO contract tests for login and transition payloads
  - worker scoring and retry helper tests
  - worker chaos resilience tests (Redis outage, DB transient failure, crash replay contract)
  - API gateway circuit-breaker behavior tests
  - assessment submission payload contract tests
  - frontend state/smoke tests
- CI checks:
  - lint
  - typecheck
  - build
  - test
  - contract tests (`pnpm test:contracts`)
  - chaos tests (`pnpm test:chaos`)
  - dependency audit (`pnpm audit --prod --audit-level high`)

## End-to-End Validation

- Local E2E candidate flow script:
  - `pnpm test:e2e`
- Script covers:
  - register/login token issuance
  - transition token generation
  - transition verification
  - question retrieval
  - submission queueing

## Load Baselines (k6)

- `pnpm load:login`
- `pnpm load:token`
- `pnpm load:submit`
- `pnpm load:fanout`
