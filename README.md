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
