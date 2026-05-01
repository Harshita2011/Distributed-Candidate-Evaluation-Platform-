# Project Handoff Context

Last updated: 2026-05-01 (Asia/Calcutta)

## Current Runtime Status
Docker Compose stack is running and reachable.

`docker compose ps` status at handoff:
- api-gateway: Up (healthy) -> `localhost:4000`
- auth-service: Up (healthy) -> `localhost:4001`
- assessment-engine: Up (healthy) -> `localhost:3002`
- candidate-portal: Up (healthy) -> `localhost:3001`
- employer-dashboard: Up (healthy) -> `localhost:3003`
- evaluation-worker: Up (no healthcheck defined) -> `localhost:4010`
- postgres: Up (healthy) -> `localhost:5433`
- redis: Up (healthy) -> `localhost:6379`
- prometheus: Up -> `localhost:9090`
- grafana: Up -> `localhost:3004`

Endpoint checks passed:
- `http://localhost:4001/auth/health` -> 200
- `http://localhost:4000/employer/health` -> 200
- `http://localhost:3001` -> 200
- `http://localhost:3002` -> 200
- `http://localhost:3003` -> 200
- `http://localhost:9090/-/healthy` -> 200
- `http://localhost:3004/login` -> 200

## Changes Made During Recovery

### 1) Dockerfile fixes
File: `Dockerfile`
- Added Prisma generation in builder stage before filtered build:
  - `RUN pnpm db:generate && pnpm --filter ${TARGET} build`
- Optimized ownership copy to avoid expensive recursive `chown`:
  - Replaced:
    - `COPY --from=builder /app /app`
    - `RUN chown -R app:app /app`
  - With:
    - `COPY --from=builder --chown=app:app /app /app`
- Installed healthcheck dependency in runner image:
  - `apt-get install -y --no-install-recommends wget ca-certificates`

### 2) Compose app port alignment
File: `docker-compose.yml`
- Added env `PORT` for Next.js apps so container listen ports match published ports:
  - assessment-engine: `PORT=3002`
  - candidate-portal: `PORT=3001`
  - employer-dashboard: `PORT=3003`

## Root Causes Encountered
- Docker Desktop/WSL instability (`_ping` 500 / deadline exceeded / containerd temp mount I/O errors).
- Auth service marked unhealthy due to missing `wget` in image (healthcheck tool missing).
- Frontend apps initially started with `--no-build` and old images (missing `.next` build artifacts).
- Evaluation worker crash loop from stale image missing `dist/main.js`.

## Stable Run Pattern Used
- Sequential operations to reduce Docker Desktop strain:
  - `COMPOSE_PARALLEL_LIMIT=1`
  - Build/start services one-by-one when needed.

## Useful Commands For Next AI
From repo root `D:\Zetheta`:

Check status:
- `docker compose ps`
- `docker compose logs --tail 150 <service>`

Restart full stack (without rebuild):
- `docker compose up -d`

Rebuild specific service safely:
- `$env:COMPOSE_PARALLEL_LIMIT='1'`
- `docker compose --progress=plain build <service>`
- `docker compose up -d --no-build <service>`

If Docker daemon becomes unstable again:
- `wsl --shutdown`
- Restart Docker Desktop
- Confirm with `docker info` before running compose.

## Notes
- Repo appears uninitialized from git perspective in this environment (no valid `HEAD` seen earlier); do not rely on git history for this recovery session.
- `evaluation-worker` has no Docker healthcheck in compose; "Up" is expected without healthy/unhealthy label.
