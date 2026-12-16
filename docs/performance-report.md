# Zetheta Platform — Phase 3 Performance & Load Testing Report

**Platform:** Zetheta Distributed Candidate Evaluation Platform  
**Tooling:** `grafana/k6:latest` (`k6 v2.3.0`) + BullMQ Concurrent Pipeline Benchmark + Docker Container Telemetry

---

## 1. Benchmark Environment & Resource Configuration

- **Host:** Windows host executing compiled production bundles (`node dist/main.js`, `next start`) for `auth-service` (`4001`), `api-gateway` (`4000`), `evaluation-worker` (`4010`), and `assessment-engine` (`3002`).
- **Infrastructure Containers:** `postgres:16-alpine` (`5435:5432`), `redis:7-alpine` (`6379:6379`), `prom/prometheus:v2.53.0` (`9090`), `grafana/grafana:11.0.0` (`3004`).
- **Load Generator:** `grafana/k6:latest` (`k6 v2.3.0`, `linux/amd64`) communicating over `host.docker.internal` (`--summary-trend-stats=avg,min,med,max,p(90),p(95),p(99)`).
- **Configured Rate Limits (Security Guards Active During Benchmarks):**
  - `auth-service`: Global `120 req / 60s`; Auth endpoints (`/auth/login`, `/auth/register`, `/auth/employer/login`) `20 req / 60s`.
  - `api-gateway`: Global `240 req / 60s`; Auth proxy routes `30 req / 60s`.
  - `assessment-engine`: Candidate submission rate limiter `6 req / 60s` + Redis atomic submission lock (`NX EX 30`).

---

## 2. k6 HTTP Endpoint Benchmarks

### 2.1 Scenario Summary Across Endpoints & Concurrency Levels

| Scenario | VUs | Duration | Total Reqs | Throughput (`req/s`) | Check Pass Rate | HTTP 2xx Count | Guarded 4xx (`409`/`429`) Count | `5xx` Count |
|---|---|---|---|---|---|---|---|---|
| **Candidate Login** (`scenarios/login.js`) | 10 | 10s | 100 | 9.16 req/s | 18.00% (`r.status === 200`) | 18 | 82 (`429` auth rate-limit) | 0 |
| **Transition Token Issuance** (`scenarios/token-issuance.js`) | 10 | 10s | 100 | 8.48 req/s | 100.00% (`status < 500`) | 86 | 14 (`429` global limiter) | 0 |
| **Assessment Submission Guard** (`scenarios/submission.js`) | 30 | 10s | 300 | 27.28 req/s | 100.00% (`[200, 409, 429]`) | 0 (already submitted) | 300 (`409` duplicate guard / `429` rate limit) | 0 |
| **Employer Dashboard Query** (`scenarios/dashboard-fanout.js`) | **10** | 10s | 100 | 9.92 req/s | 100.00% (`status < 500`) | 35 | 65 (`429` global limiter) | 0 |
| **Employer Dashboard Query** (`scenarios/dashboard-fanout.js`) | **50** | 10s | 500 | 44.18 req/s | 100.00% (`status < 500`) | 100 | 400 (`429` global limiter) | 0 |
| **Employer Dashboard Query** (`scenarios/dashboard-fanout.js`) | **100** | 10s | 1,000 | 98.05 req/s | 100.00% (`status < 500`) | 140 | 860 (`429` global limiter) | 0 |
| **Employer Dashboard Query** (`scenarios/dashboard-fanout.js`) | **250** | 10s | 2,500 | 205.20 req/s | 100.00% (`status < 500`) | 0 (window saturated) | 2,500 (`429` global limiter) | 0 |

### 2.2 Latency Distributions (`http_req_duration`)

| Scenario (VUs) | Scope | Min | Avg | p50 (`med`) | p90 | p95 | p99 | Max |
|---|---|---|---|---|---|---|---|---|
| **Candidate Login (10 VUs)** | All requests | 0.75 ms | 64.25 ms | 2.08 ms | 377.05 ms | 499.84 ms | 502.89 ms | 554.70 ms |
| **Candidate Login (10 VUs)** | `200 OK` (bcrypt 12-round auth) | 57.62 ms | 366.50 ms | 437.32 ms | 501.95 ms | 510.22 ms | 545.80 ms | 554.70 ms |
| **Transition Token (10 VUs)** | All requests | 3.52 ms | 9.52 ms | 7.65 ms | 15.89 ms | 26.50 ms | 28.56 ms | 29.28 ms |
| **Transition Token (10 VUs)** | `201 Created` (`jose` + Redis NX) | 3.52 ms | 9.76 ms | 7.84 ms | 25.05 ms | 26.94 ms | 28.67 ms | 29.28 ms |
| **Submission Guard (30 VUs)** | Guarded rejects (`409`/`429`) | 70.60 ms | 97.38 ms | 78.95 ms | 157.19 ms | 158.82 ms | 168.71 ms | 185.86 ms |
| **Dashboard Query (10 VUs)** | `200 OK` (PostgreSQL Prisma query) | 4.38 ms | 16.40 ms | 6.35 ms | 43.63 ms | 45.36 ms | 47.92 ms | 47.99 ms |
| **Dashboard Query (50 VUs)** | `200 OK` (PostgreSQL Prisma query) | 3.94 ms | 21.11 ms | 22.39 ms | 35.00 ms | 35.67 ms | 36.23 ms | 36.25 ms |
| **Dashboard Query (100 VUs)** | `200 OK` (PostgreSQL Prisma query) | 5.23 ms | 51.89 ms | 52.53 ms | 83.33 ms | 97.63 ms | 99.72 ms | 100.16 ms |
| **Dashboard Query (250 VUs)** | All requests (`429` fast-path guard) | 0.46 ms | 6.30 ms | 1.58 ms | 12.98 ms | 34.69 ms | 80.43 ms | 96.61 ms |

---

## 3. Worker Pipeline & End-to-End Scoring Throughput

**Test Command:** `npx tsx scripts/phase3-k6-runner.ts --worker-only` (25 distinct pre-verified applications with 72-question submissions dispatched concurrently)

- **HTTP Submission Burst (`POST /api/submit`):** `25 / 25` accepted in **276 ms** (`0` failures)
- **End-to-End Evaluation Drain (`EVALUATED` in PostgreSQL):** `25 / 25` evaluated in **545 ms** total (**45.87 evaluations/sec** sustained on a single worker instance)
- **Prometheus Worker Metrics Snapshot:**
  - `evaluation_worker_success_total`: `25`
  - `evaluation_worker_failure_total`: `0`
  - `evaluation_success_rate`: `1.0` (`100%`)
  - `evaluation_queue_lag_jobs`: `0`
  - `evaluation_worker_duration_seconds`:
    - `sum = 0.7279 s` over `25` jobs (**mean = 29.1 ms** per evaluation transaction)
    - `21 / 25` jobs completed in `<= 25 ms`; `25 / 25` completed in `<= 250 ms`
  - `submission_to_score_duration_seconds` (submission timestamp to final `EVALUATED` DB commit):
    - `sum = 4.946 s` over `25` jobs (**mean = 197.8 ms** end-to-end)
    - `25 / 25` completed in `<= 250 ms`

---

## 4. Infrastructure Container Resource Utilization

Captured immediately following concurrent evaluation processing via `docker stats --no-stream`:

| Container | CPU % | Memory Usage / Limit |
|---|---|---|
| `zetheta-postgres` | `0.02%` | `73.21 MiB / 6.621 GiB` |
| `zetheta-redis` | `0.38%` | `8.332 MiB / 6.621 GiB` |
| `zetheta-prometheus-1` | `0.03%` | `36.76 MiB / 6.621 GiB` |
| `zetheta-grafana-1` | `0.05%` | `71.43 MiB / 6.621 GiB` |

---

## 5. Key Performance Observations & Engineering Bottlenecks

1. **Intentional Rate-Limit Saturation vs. Backend Capacity:**
   - Under single-IP k6 bursts above `20 req/min` on login or `240 req/min` globally on `api-gateway`, `express-rate-limit` cleanly shed excess load (`HTTP 429`) in `< 2 ms` median latency without any `5xx` errors or Node process crashes, even at `250 VUs` (`205.20 req/s`).
2. **Bcrypt Work Factor 12 CPU Cost on Candidate Login:**
   - Candidate login (`bcrypt.compare` with work factor 12) averaged `366.5 ms` (`p95: 510.2 ms`) at 10 VUs—an expected security trade-off against offline brute-force attacks.
3. **Database Query Scaling (`GET /employer/candidates`):**
   - For authenticated `200 OK` queries returning 70+ questions/candidate rows across `10 -> 50 -> 100 VUs`, `p50` scaled cleanly from `6.35 ms` -> `22.39 ms` -> `52.53 ms`, staying under `100 ms` at `p99` (`99.72 ms`).
4. **Synchronous Console Logging Pipe Hazard (Discovered & Mitigated in Harness):**
   - `api-gateway` and `auth-service` log JSON access records synchronously to `stdout`. When spawned under un-drained OS pipes, blocking `stdout` stalled request completion; routing logs to disk or non-blocking log streams resolves this in production deployments.
