# Zetheta Platform — Phase 3 End-to-End Validation & QA Report

**Platform:** Zetheta Distributed Candidate Evaluation Platform  
**Validation Scope:** End-to-End Integration, Negative Security Boundaries, Distributed Concurrency/Idempotency, Fault Injection, Observability, Frontend Browser E2E, and Monorepo Quality Gates

---

## 1. Test Environment

- **Host OS:** Windows (Node.js `v22.19.0`, `pnpm v10.10.0`, Google Chrome headless via `playwright-core`)
- **Container Runtime:** Docker Desktop `29.4.1`, Docker Compose `v5.1.3`
- **Backing Infrastructure Containers:**
  - `postgres:16-alpine` (`zetheta-postgres`, host port `5435:5432`)
  - `redis:7-alpine` (`zetheta-redis`, host port `6379:6379`)
  - `prom/prometheus:v2.53.0` (`zetheta-prometheus-1`, host port `9090:9090`)
  - `grafana/grafana:11.0.0` (`zetheta-grafana-1`, host port `3004:3000`)
- **Services Under Test:**
  - `@zetheta/auth-service` (`http://localhost:4001`)
  - `@zetheta/api-gateway` (`http://localhost:4000`, WebSocket `/events`)
  - `@zetheta/evaluation-worker` (`http://localhost:4010` Prometheus metrics)
  - `@zetheta/candidate-portal` (`http://localhost:3001`)
  - `@zetheta/assessment-engine` (`http://localhost:3002`)
  - `@zetheta/employer-dashboard` (`http://localhost:3003`)
- **Seeded Dataset:** 72 technical assessment questions in PostgreSQL (`questions` table).

---

## 2. Issues Discovered & Fixes Applied During Phase 3

| # | Area | Error Observed | Root Cause | Fix Applied | Verification |
|---|---|---|---|---|---|
| 1 | `services/api-gateway/src/auth-proxy/auth-proxy.service.ts` | Invalid login (`401`) and duplicate registration (`409`) returned `502 Bad Gateway` through API Gateway | `AuthProxyService.forward` caught all `AxiosError` rejections (including upstream `4xx`), incremented failure counter, tripped the circuit breaker, and rethrew `BadGatewayException` | Forward upstream `4xx` responses directly using `HttpException(error.response.data, error.response.status)` and call `breaker.onSuccess()` so client/auth errors do not trip the circuit breaker | Added `auth-proxy.service.spec.ts` (2 tests) and verified 401/409 in `scripts/phase3-runner.ts` |
| 2 | `apps/assessment-engine/app/api/submit/route.ts` & `services/evaluation-worker/src/worker/worker.app.ts` | Submitted assessments remained in `SUBMITTED` status and logged `Custom Id cannot contain :` in `failed_evaluation_jobs` | BullMQ v5 prohibits `:` in custom `jobId` values (`${applicationId}:${submissionId}` and `${submissionId}:${job.attemptsMade}`) | Switched BullMQ `jobId` values to hyphenated identifiers (`${applicationId}-${submissionId}` and `${submissionId}-dlq-${job.attemptsMade}`), tracked actual `queued` boolean in `/api/submit`, and updated `worker-transaction.spec.ts` | Full E2E flow (`72/72` evaluated), DLQ tests, and `worker-transaction.spec.ts` pass |
| 3 | `docker-compose.yml` & `infra/prometheus/prometheus.yml` | Prometheus loaded `0` alerting rule groups (`/api/v1/rules`) and could not scrape host-run services | `alerts.yml` was referenced by `prometheus.yml` but not mounted into the Prometheus container in `docker-compose.yml` | Mounted `./infra/prometheus/alerts.yml:/etc/prometheus/alerts.yml:ro` and added `host.docker.internal` scrape targets | Verified 4 rules loaded in `zetheta-reliability` via Prometheus HTTP API |
| 4 | `apps/employer-dashboard/app/page.tsx` & `packages/ui/src/components.tsx` | Mobile screenshot inspection showed `"Sort by Score (High..."` truncation in sort select (`w-44`) and badge pill line wrapping on 375px screens | Fixed width (`w-44`) constrained select label on narrow/default viewports; `Badge` lacked `whitespace-nowrap` | Widened sort container to `w-full sm:w-56` (status filter `w-full sm:w-40`) and added `whitespace-nowrap` to `Badge` | Verified cleanly in updated `14-employer-dashboard-mobile.png` (`375px` viewport) |

---

## 3. Automated Integration, Negative, Concurrency, Fault & Observability Suite

**Command Executed:** `npx tsx scripts/phase3-runner.ts` (Exit code `0`)

| Category | Test Case | Expected Behavior | Actual Behavior | Status |
|---|---|---|---|---|
| **Full Candidate Journey** | Candidate registration (`POST /candidate/register`) | Returns `201` with `candidateId` & JWT `accessToken` | Returned `201` with valid candidate & token | **PASS** |
| **Full Candidate Journey** | Invalid credentials check (`POST /candidate/login`) | Returns `401 Unauthorized` | Returned `401 Unauthorized` | **PASS** |
| **Full Candidate Journey** | Valid login, transition token issue & verify | Transition verified once (`200`), returns `applicationId` | Returned `200` with active session & `applicationId` | **PASS** |
| **Full Candidate Journey** | Deterministic submission & evaluation (`72` questions) | DB saves `72` responses, queues job, worker scores `72/72 (100%)`, status `EVALUATED`, Socket.IO emits `evaluation_completed` & `candidate_status_changed`, Employer REST lists candidate | Score `72/72 (100%)`, `EVALUATED` status, both Socket.IO events received, candidate visible on `/employer/candidates` | **PASS** |
| **Negative Scenarios** | Duplicate registration (`candidate@zetheta.dev`) | Rejected with `409 Conflict` | Returned `409` | **PASS** |
| **Negative Scenarios** | Wrong password login | Rejected with `401 Unauthorized` | Returned `401` | **PASS** |
| **Negative Scenarios** | Unauthenticated employer query | Rejected with `401 Unauthorized` | Returned `401` | **PASS** |
| **Negative Scenarios** | Candidate JWT accessing `/employer/candidates` | Rejected (`401`/`403`) | Returned `401: Employer role required` | **PASS** |
| **Negative Scenarios** | Expired transition token (`exp` in past) | Rejected with `401` | Returned `401` | **PASS** |
| **Negative Scenarios** | Wrong JWT `aud` (`wrong-audience`) on transition token | Rejected with `401` | Returned `401` | **PASS** |
| **Negative Scenarios** | Replayed transition token | Second verification rejected with `401` | Returned `401` | **PASS** |
| **Negative Scenarios** | Non-existent `applicationId` / candidate-application mismatch / duplicate submit | Rejected with `409` | Returned `409` for all three cases | **PASS** |
| **Negative Scenarios** | Empty answers / invalid non-UUID payload | Rejected with `400 Bad Request` | Returned `400` for both | **PASS** |
| **Negative Scenarios** | Candidate token connecting to `/events` Socket.IO | Handshake rejected (`connect_error`) | Connection rejected at handshake | **PASS** |
| **Concurrency & Idempotency** | 5 concurrent `/api/verify-transition` calls with same token | Atomic Redis Lua script allows strictly `1` (`200`) and rejects `4` (`401`) | `1` succeeded, `4` rejected (`401`) | **PASS** |
| **Concurrency & Idempotency** | 5 simultaneous `POST /api/submit` calls on same app | Redis submission lock + DB guard allows strictly `1` (`200`) and blocks `4` (`409`/`429`) | `1` succeeded, `4` blocked | **PASS** |
| **Concurrency & Idempotency** | Dual worker instances (`4010`, `4011`) + 2 duplicate BullMQ jobs | Exactly `1` row in `scores`, `EVALUATED` status, `0` DLQ errors | `1` Score row, `EVALUATED`, `0` DLQ rows | **PASS** |
| **Fault Injection** | Worker stopped before submit, restarted while job pending | Submission stored as `SUBMITTED`, completes to `EVALUATED` on worker start | Evaluated cleanly upon worker restart | **PASS** |
| **Fault Injection** | Temporary Redis stop/start (`docker-compose stop/start redis`) | Services survive outage and reconnect cleanly | `/auth/health` returned `200` after restart | **PASS** |
| **Fault Injection** | Temporary Postgres stop/start (`docker-compose stop/start postgres`) | API returns safe `5xx` without crashing, recovers to `200` on restore | Returned `5xx` while down; recovered to `200` after restart | **PASS** |
| **Fault Injection** | API Gateway restart during active Socket.IO connection | Socket detects disconnect and automatically reconnects | Disconnect observed and reconnected cleanly | **PASS** |
| **Observability** | Prometheus endpoints (`:4001/metrics`, `:4000/metrics`, `:4010/`), alert rules, Grafana datasource | All metric endpoints `200`, 4 alert rules active, Grafana healthy with Prometheus datasource | Auth (`auth_transition_token_*`), Gateway (`process_*`), Worker (`evaluation_*`), Prometheus (`4` rules), Grafana (`200`) all verified | **PASS** |

---

## 4. Frontend Browser E2E Validation (Headless Google Chrome)

**Execution:** `orchestrate.js` (initial full suite, exit code `0`) and `run-gates-e2e.js` (post-UI-fix mobile verification, exit code `0`)

| Application | Checks Executed | Result | Viewport Overflow (`scrollWidth` vs `innerWidth`) |
|---|---|---|---|
| `candidate-portal` (`:3001`) | Welcome hero, Desktop (1280px) & Mobile (375px), Invalid login inline alert (`Invalid credentials`), Full candidate registration, Candidate Dashboard, Start Assessment transition modal | **PASS** | `1280 === 1280` (Desktop), `375 === 375` (Mobile) |
| `assessment-engine` (`:3002`) | URL `?token` parameter scrubbing verified (`http://localhost:3002/`), Instructions screen, Answer persistence across `Next` / `Previous`, Question Navigator palette, answering all `72` questions, Confirmation modal, Submission success screen | **PASS** | `1280 === 1280` (Desktop), `375 === 375` (Mobile) |
| `employer-dashboard` (`:3003`) | Employer Login (`/login`), Funnel Metric Cards (`42` total, real backend counts), Candidate Search, Status Filtering (`EVALUATED`), Score Sorting, `Live Feed` & `Dead-Letter Queue` tabs, Mobile responsive table & filter layout (`375px`), Sign Out redirect to `/login` | **PASS** | `1280 === 1280` (Desktop), `375 === 375` (Mobile) |

- **Page Uncaught Exceptions:** `0`
- **Browser Console Errors Observed:** 5 benign resource/auth errors during negative testing (`404 Not Found` for missing `/favicon.ico` on `localhost:3001`, `3002`, `3003/login`; and expected `401 Unauthorized` network log during the intentional invalid-password test on `localhost:3001`).

---

## 5. Quality Gates Execution Results (Post-Final-Edit)

| Command | Scope / Outcome | Exit Code |
|---|---|---|
| `pnpm lint` | 10/10 workspace packages (`0` ESLint warnings or errors across all 3 Next.js apps) | `0` |
| `pnpm typecheck` | 10/10 workspace packages passed strict TypeScript checks | `0` |
| `pnpm test` | 10/10 packages passed (`auth-service` 4 suites/20 tests, `api-gateway` 4 suites/10 tests, `evaluation-worker` 4 suites/16 tests, `assessment-engine` 15 passed, `employer-dashboard` 1 passed, `candidate-portal` 1 passed) | `0` |
| `pnpm test:contracts` | `dto-contract.spec.ts` (2/2) + `assessment-engine` (15/15) passed | `0` |
| `pnpm test:chaos` | `chaos.spec.ts` (3/3) passed | `0` |
| `E2E_AUTO_START=false pnpm test:e2e` | `scripts/e2e-candidate-flow.ts` passed end-to-end against live services | `0` |
| `pnpm build` | 10/10 packages built cleanly (`next build` + `tsc`) | `0` |
| `pnpm audit --prod --audit-level critical` | `0 critical` vulnerabilities found | `0` |
| `pnpm audit --prod --audit-level high` | 72 total vulnerabilities (`3 low | 36 moderate | 33 high`, `0 critical`) | `1` (Non-zero due to high transitive advisories) |

---

## 6. Dependency Audit Context & Remaining Limitations

1. **Transitive High-Severity Advisories (`pnpm audit --prod --audit-level high`):**
   - `0 critical` vulnerabilities remain.
   - 33 high-severity transitive findings were reported across dependencies inside existing NestJS 10, Socket.IO 4.8, and Next.js 15 dependency trees (`axios`, `ws`, `engine.io`, `socket.io-parser`, `sharp`, `postcss`, `nanoid`, `source-map-js`, `follow-redirects`, `zod`, `body-parser`, `form-data`). Upgrading major framework versions (`@nestjs/*` or `axios` / `socket.io` major lines) was avoided per Phase 1/Phase 3 compatibility constraints to prevent breaking contracts; strict payload validation (`class-validator` whitelist + Zod + size checks) and `next` (`^15.5.28`) overrides mitigate exposure.
2. **Windows `sharp` Optional Linux Dependencies:**
   - When `pnpm install` runs on Windows, unused Linux/macOS optional `@img/*` packages under `sharp@0.34.5` may trigger Next.js `collect build traces` `EACCES` errors unless non-Windows optional directories are cleaned prior to `pnpm build`.
3. **Favicon Assets:**
   - Dedicated `favicon.ico` files are not yet present in `apps/*/app` or `public/`, causing benign browser console `404` requests for `/favicon.ico`.
