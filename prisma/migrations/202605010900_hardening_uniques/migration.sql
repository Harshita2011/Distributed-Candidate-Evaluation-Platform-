CREATE UNIQUE INDEX "responses_application_id_question_id_key"
ON "responses"("application_id", "question_id");

CREATE UNIQUE INDEX "failed_evaluation_jobs_submission_id_application_id_key"
ON "failed_evaluation_jobs"("submission_id", "application_id");

