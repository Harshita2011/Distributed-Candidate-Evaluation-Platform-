# Failure Recovery

## API Upstream Recovery

- API gateway uses auth request timeouts and a circuit breaker.
- When the breaker is open, auth calls fail fast to protect latency and prevent cascading failures.
- Breaker state is exported as metrics for alerting.

## Submission and Queue Recovery

- Submission path validates payload contracts and enforces candidate-level throttling.
- Duplicate and race-safe boundaries:
  - Redis lock `submission-lock:<applicationId>`
  - DB status transition guard
- If queue write fails, the payload is written to `failed_evaluation_jobs`.

## Formal DLQ and Replay

- Worker writes hard failures to:
  - persisted table `failed_evaluation_jobs`
  - BullMQ DLQ `evaluation-dead-letter-queue`
- Replay mechanisms:
  - automated replay loop in worker
  - manual replay endpoints in API gateway (`/employer/dlq/*`)
  - replay controls in employer dashboard

## Cleanup and Retention

- Scheduled cleanup removes:
  - expired nonce rows
  - stale event dedupe keys
  - stale submission locks
  - failed job records older than retention window

## Graceful Shutdown

- NestJS services enable shutdown hooks for controlled request drain.
- Worker supports explicit `stop()` to close worker, queue events, queue clients, Redis, and DB connections before exit.
