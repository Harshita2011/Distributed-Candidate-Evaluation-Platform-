# Deployment

## Local Startup

```bash
docker compose up --build
```

## Exposed Ports

- 3001 candidate-portal
- 3002 assessment-engine
- 3003 employer-dashboard
- 3004 grafana
- 4000 api-gateway
- 4001 auth-service
- 4010 evaluation-worker metrics
- 5432 postgres
- 6379 redis
- 9090 prometheus

## Container Security

- non-root runtime user in Dockerfile
- env-based secrets
- per-service health checks
- restart policies enabled
- strict startup validation for required env variables and secret minimum lengths

## Required Secrets

- `JWT_ACCESS_SECRET` (min 32 chars)
- `JWT_TRANSITION_SECRET` (min 32 chars)
- `EMPLOYER_EMAIL`
- `EMPLOYER_PASSWORD` (min 8 chars)
