# API Design

## Gateway Endpoints

### Candidate

- POST /candidate/register
- POST /candidate/login
- POST /candidate/employer/login
- POST /candidate/transition-token

### Employer

- All `/employer/*` business endpoints require `Authorization: Bearer <employer_jwt>`.
- GET /employer/funnel
- GET /employer/candidates?search=&status=
- GET /employer/scores/:applicationId
- GET /employer/health

## Auth Service Endpoints

- POST /auth/register
- POST /auth/login
- POST /auth/transition-token
- POST /auth/verify-transition-token
- GET /auth/health

## Assessment Engine Endpoints

- POST /api/verify-transition
- GET /api/questions
- POST /api/submit

## Realtime Events

- candidate_submitted
- evaluation_completed
- candidate_status_changed
