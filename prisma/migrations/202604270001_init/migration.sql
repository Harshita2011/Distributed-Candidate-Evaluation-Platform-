-- CreateEnum
CREATE TYPE "CandidateStatus" AS ENUM ('APPLIED', 'ATTEMPTED', 'EVALUATED');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('CREATED', 'STARTED', 'SUBMITTED', 'EVALUATED');

CREATE TABLE "candidates" (
    "id" UUID PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "status" "CandidateStatus" NOT NULL DEFAULT 'APPLIED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "candidates_email_key" ON "candidates"("email");
CREATE INDEX "candidates_email_idx" ON "candidates"("email");
CREATE INDEX "candidates_status_idx" ON "candidates"("status");

CREATE TABLE "applications" (
    "id" UUID PRIMARY KEY,
    "candidate_id" UUID NOT NULL REFERENCES "candidates"("id") ON DELETE CASCADE,
    "session_token_id" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "status" "ApplicationStatus" NOT NULL DEFAULT 'CREATED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "applications_candidate_id_status_idx" ON "applications"("candidate_id", "status");
CREATE INDEX "applications_started_at_idx" ON "applications"("started_at");

CREATE TABLE "questions" (
    "id" UUID PRIMARY KEY,
    "question_text" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "correct_answer" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "responses" (
    "id" UUID PRIMARY KEY,
    "application_id" UUID NOT NULL REFERENCES "applications"("id") ON DELETE CASCADE,
    "question_id" UUID NOT NULL REFERENCES "questions"("id") ON DELETE CASCADE,
    "selected_answer" TEXT NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submission_id" UUID NOT NULL
);
CREATE INDEX "responses_application_id_idx" ON "responses"("application_id");
CREATE INDEX "responses_submitted_at_idx" ON "responses"("submitted_at");
CREATE INDEX "responses_submission_id_idx" ON "responses"("submission_id");

CREATE TABLE "scores" (
    "id" UUID PRIMARY KEY,
    "application_id" UUID NOT NULL UNIQUE REFERENCES "applications"("id") ON DELETE CASCADE,
    "score" INTEGER NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "evaluated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "worker_version" TEXT NOT NULL
);
CREATE INDEX "scores_evaluated_at_idx" ON "scores"("evaluated_at");

CREATE TABLE "failed_evaluation_jobs" (
    "id" UUID PRIMARY KEY,
    "submission_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "failure_reason" TEXT NOT NULL,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "next_retry_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "failed_evaluation_jobs_next_retry_at_idx" ON "failed_evaluation_jobs"("next_retry_at");

CREATE TABLE "used_nonces" (
    "id" UUID PRIMARY KEY,
    "nonce" TEXT NOT NULL UNIQUE,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "used_nonces_expires_at_idx" ON "used_nonces"("expires_at");