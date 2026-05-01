# Schema Design

## Tables

- candidates
- applications
- questions
- responses
- scores
- failed_evaluation_jobs
- used_nonces

## Hot Path Indexes

- candidates(email), candidates(status)
- applications(candidate_id, status), applications(started_at)
- responses(application_id), responses(submitted_at), responses(submission_id)
- scores(evaluated_at), scores(application_id unique)
- failed_evaluation_jobs(next_retry_at)

## Relationship Notes

- candidate -> applications (1:N)
- application -> responses (1:N)
- application -> score (1:1)
- response -> question (N:1)

## Data Integrity

- strong FK constraints with cascade deletes for dependent rows
- unique application-level score to enforce idempotent evaluation persistence