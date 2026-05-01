# Pipeline Design

## Event Sequence

1. Assessment submission payload contract is validated (UUIDs, answer count, duplicate question IDs, payload integrity).
2. Candidate-level submission rate limit is applied.
3. Submission is lock-guarded (`submission-lock:<applicationId>`) and persisted in PostgreSQL.
4. `evaluation.requested` is enqueued to BullMQ.
5. Evaluation worker consumes, computes score, and writes score atomically.
6. Realtime events are published via Redis pub/sub with dedupe keys.
7. API gateway websocket namespace broadcasts to employer dashboard clients.

## Reliability and Fault Tolerance

- Auth upstream protection:
  - request timeout to auth service
  - circuit breaker with open/half-open/closed states
- Queue resilience:
  - exponential retries
  - failed jobs persisted in `failed_evaluation_jobs`
  - formal DLQ queue (`evaluation-dead-letter-queue`)
  - replay loop with backoff and replay counters
- Idempotency:
  - unique score per application
  - duplicate-safe event publish via `SET NX`
  - status transition guards for submissions
- Scheduled cleanup:
  - expired nonces
  - stale dedupe keys
  - stale submission locks
  - failed job retention pruning
