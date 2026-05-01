export type CandidateStatus = 'APPLIED' | 'ATTEMPTED' | 'EVALUATED';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  type: 'access';
}

export interface TransitionTokenPayload {
  candidateId: string;
  sessionId: string;
  nonce: string;
  aud: 'assessment-engine';
  iat: number;
  exp: number;
}

export interface TransitionTokenResponse {
  token: string;
  expiresInSeconds: number;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  candidateId: string;
  email: string;
  name: string;
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  questionText: string;
  options: QuestionOption[];
}

export interface SubmitAnswerItem {
  questionId: string;
  selectedAnswer: string;
}

export interface SubmitAssessmentRequest {
  applicationId: string;
  answers: SubmitAnswerItem[];
}

export interface EvaluationRequestedEvent {
  type: 'evaluation.requested';
  submissionId: string;
  applicationId: string;
  candidateId: string;
  idempotencyKey: string;
  attempt: number;
  requestedAt: string;
}

export interface CandidateSubmittedEvent {
  type: 'candidate_submitted';
  applicationId: string;
  candidateId: string;
  submittedAt: string;
}

export interface EvaluationCompletedEvent {
  type: 'evaluation_completed';
  applicationId: string;
  candidateId: string;
  score: number;
  percentage: number;
  evaluatedAt: string;
}

export interface CandidateStatusChangedEvent {
  type: 'candidate_status_changed';
  applicationId: string;
  candidateId: string;
  status: CandidateStatus;
  changedAt: string;
}