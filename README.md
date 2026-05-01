# Zetheta Distributed Candidate Evaluation Platform

This monorepo implements a production-style distributed candidate evaluation platform with secure cross-app authentication, asynchronous scoring, realtime employer updates, and observability.

## Architecture

- Apps
  - `apps/candidate-portal` (Next.js)
  - `apps/assessment-engine` (Next.js + API routes)
  - `apps/employer-dashboard` (Next.js)
- Services
  - `services/api-gateway` (NestJS)
  - `services/auth-service` (NestJS)
  - `services/evaluation-worker` (BullMQ worker)
- Packages
  - `packages/shared-types`
  - `packages/utils`
  - `packages/config`

## Local Development

```bash
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

## Docker (single command)

```bash
docker compose up --build
```

Docker prerequisite: ensure Docker Desktop/Engine is running first (`docker info` should succeed).

## Security Highlights

- Access JWT for candidate login
- Access JWT with `employer` role for dashboard APIs and websocket events
- 60-second signed transition JWT with strict audience
- Single-use nonce stored in Redis and invalidated on first verification
- Helmet + rate limiting + request id propagation
- Strict env validation for required secrets (no hardcoded secret fallbacks)

## Observability

- JSON structured request logs in services
- `/metrics` endpoints for Prometheus scraping
- Grafana provisioning for preloaded dashboard

## Testing

- Unit/integration test scaffolds in services
- CI workflow for lint/build/test/typecheck
- Dependency audit gate in CI (`pnpm audit --prod --audit-level high`)
- End-to-end candidate flow script: `pnpm test:e2e`

Final validation sequence:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
pnpm audit --prod --audit-level critical
docker compose up --build
```

`pnpm test:e2e` will auto-start required Docker services when reachable endpoints are not up. Set `E2E_AUTO_START=false` to require manual startup.
`pnpm audit` currently reports one known high transitive advisory (`GHSA-r5fr-rjxr-66jc`) in the `@nestjs/config -> lodash` chain; use the `critical` gate for submission blocking.

## Documentation

See `docs/`:

- `plan.md`
- `schema-design.md`
- `api-design.md`
- `token-security.md`
- `security-audit.md`
- `pipeline-design.md`
- `architecture-diagrams.md`
- `deployment.md`
- `failure-recovery.md`
- `testing.md`
- `retrospective.md`
