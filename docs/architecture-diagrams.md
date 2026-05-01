# Architecture Diagrams

## System Context

```mermaid
flowchart LR
  C[Candidate] --> CP[Candidate Portal]
  C --> AE[Assessment Engine]
  E[Employer] --> ED[Employer Dashboard]

  CP --> G[API Gateway]
  ED --> G
  AE --> G

  G --> A[Auth Service]
  G --> P[(PostgreSQL)]
  G --> R[(Redis)]
  AE --> P
  AE --> R

  AE --> Q[BullMQ Queue]
  Q --> W[Evaluation Worker]
  W --> P
  W --> R

  R --> WS[Realtime Pub/Sub]
  WS --> G
  G --> ED
```

## Secure Transition Token Flow

```mermaid
sequenceDiagram
  participant CP as Candidate Portal
  participant G as API Gateway
  participant A as Auth Service
  participant R as Redis
  participant AE as Assessment Engine

  CP->>G: POST /candidate/transition-token
  G->>A: POST /auth/transition-token (candidate JWT)
  A->>A: Validate candidate JWT + session binding
  A->>R: SET nonce with TTL
  A-->>G: 60s transition JWT (aud=assessment-engine)
  G-->>CP: Transition token

  CP->>AE: Launch assessment with transition token
  AE->>A: POST /auth/verify-transition-token
  A->>R: Validate nonce exists
  A->>R: Delete nonce (single use)
  A-->>AE: Verification success/failure
```

## Submission and Evaluation Pipeline

```mermaid
sequenceDiagram
  participant AE as Assessment Engine
  participant P as PostgreSQL
  participant Q as BullMQ
  participant W as Evaluation Worker
  participant R as Redis
  participant G as API Gateway
  participant ED as Employer Dashboard

  AE->>AE: Validate payload contract + rate limit
  AE->>R: Acquire submission lock
  AE->>P: Persist submission
  AE->>Q: Enqueue evaluation.requested
  Q->>W: Deliver job
  W->>W: Score + retry/backoff on failure
  W->>P: Persist score and status
  W->>R: Publish evaluation_completed (dedupe key)
  R->>G: Pub/Sub event
  G->>ED: Websocket update
```
