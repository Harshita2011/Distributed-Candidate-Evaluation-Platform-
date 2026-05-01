# Plan

## Architecture Summary

This repository implements a distributed candidate evaluation platform with:

- Frontends: candidate-portal, assessment-engine, employer-dashboard
- Services: api-gateway, auth-service, evaluation-worker
- Data plane: PostgreSQL, Redis/BullMQ
- Observability: Prometheus + Grafana + structured JSON logs

## Milestones

1. Foundation: monorepo, standards, environment contracts
2. Core: auth-service, gateway, Prisma schema, secure transition token
3. Candidate + Assessment flow: token verify, questions, submission
4. Distributed evaluation: queue + worker + realtime updates
5. Hardening: metrics, security middleware, Docker health checks
6. Quality: tests, CI, docs completion

## Rubric Mapping

- Security correctness: short-lived single-use transition tokens + nonce invalidation
- Distributed reliability: async queue, retries, failed-job fallback replay
- Documentation quality: docs folder with architecture, API, security, deployment, retrospective
- Scalability/readability: modular monorepo + shared contracts + Prisma indexed schema