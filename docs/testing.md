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
  - By default this script auto-starts required Docker services (`postgres`, `redis`, `migrate`, `auth-service`, `api-gateway`, `assessment-engine`) if they are not already healthy.
  - If Docker is unavailable, start Docker Desktop/Engine first.
  - To disable auto-start behavior: `E2E_AUTO_START=false pnpm test:e2e`
- Script covers:
  - register/login token issuance
  - transition token generation
  - transition verification
  - dynamic question retrieval (adapts automatically to seeded dataset size, avoiding hardcoded question counts)
  - submission queueing matching exact backend expectations

## Final Submission Validation

Run in order:

1. `pnpm lint`
2. `pnpm typecheck`
3. `pnpm test`
4. `pnpm test:e2e`
5. `pnpm build`
6. `pnpm audit --prod --audit-level critical`
7. `docker compose up --build`

Docker prerequisite:

- Docker daemon must be running (`docker info` should succeed) before Docker-based checks.
- Current known advisory context: `pnpm audit` reports one high transitive advisory (`GHSA-r5fr-rjxr-66jc` via `@nestjs/config -> lodash`) without an available in-range fix in this dependency chain.

## Load Baselines (k6)

- `pnpm load:login`
- `pnpm load:token`
- `pnpm load:submit`
- `pnpm load:fanout`
