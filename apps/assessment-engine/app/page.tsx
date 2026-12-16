'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AssessmentNavigator,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  EmptyState,
  LoadingIndicator,
  ProgressBar,
  QuestionCard,
  Skeleton,
} from '@zetheta/ui';
import type { QuestionPaletteItem, StatusTone } from '@zetheta/ui';
import { canSubmitAllQuestions } from './state';

type Question = {
  id: string;
  questionText: string;
  options: Array<{ id: string; text: string }>;
};

type SessionState = {
  candidateId: string;
  applicationId: string;
  valid: boolean;
};

type Stage = 'verifying' | 'instructions' | 'active' | 'submitting' | 'submitted' | 'error';

export default function AssessmentEnginePage() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = useState(0);

  const [stage, setStage] = useState<Stage>('verifying');
  const [errorMessage, setErrorMessage] = useState('');
  const [submissionId, setSubmissionId] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const candidatePortalUrl =
    process.env.NEXT_PUBLIC_CANDIDATE_PORTAL_URL ?? 'http://localhost:3000';

  useEffect(() => {
    const runVerification = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('token');

        if (token) {
          // Immediately expunge transition token from address bar to prevent browser history & Referer leakage
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        if (!token) {
          setErrorMessage(
            'Missing assessment transition token. Please start your assessment from the Candidate Portal.',
          );
          setStage('error');
          return;
        }

        const verifyRes = await fetch('/api/verify-transition', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });

        const verifyData = await verifyRes.json();
        if (!verifyRes.ok) {
          setErrorMessage(
            verifyData.message ??
              'Token verification failed or token has already been consumed/expired.',
          );
          setStage('error');
          return;
        }

        setSession(verifyData);

        // Fetch question set
        const qRes = await fetch('/api/questions');
        const qData = await qRes.json();
        if (!qRes.ok || !qData.questions?.length) {
          setErrorMessage('Unable to load assessment questions. Please try again shortly.');
          setStage('error');
          return;
        }

        setQuestions(qData.questions);
        setStage('instructions');
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'An unexpected connection error occurred during verification.',
        );
        setStage('error');
      }
    };

    void runVerification();
  }, []);

  // Keyboard navigation for active stage
  useEffect(() => {
    if (stage !== 'active' || questions.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if modifier keys are pressed or typing in an input
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' && target.getAttribute('type') !== 'radio') return;

      if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((prev) => prev - 1);
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const currentQ = questions[currentIndex];
        const optIndex = parseInt(e.key, 10) - 1;
        if (currentQ && currentQ.options[optIndex]) {
          const selectedOptId = currentQ.options[optIndex].id;
          setAnswers((prev) => ({ ...prev, [currentQ.id]: selectedOptId }));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, currentIndex, questions]);

  const answeredCount = Object.keys(answers).length;
  const totalQuestions = questions.length;
  const isComplete = useMemo(
    () => canSubmitAllQuestions(totalQuestions, answeredCount),
    [totalQuestions, answeredCount],
  );

  const paletteItems: QuestionPaletteItem[] = useMemo(() => {
    return questions.map((q, idx) => ({
      questionNumber: idx + 1,
      id: q.id,
      isAnswered: Boolean(answers[q.id]),
      isCurrent: idx === currentIndex,
    }));
  }, [questions, answers, currentIndex]);

  const handleSelectOption = (optionId: string) => {
    const currentQ = questions[currentIndex];
    if (!currentQ) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQ.id]: optionId,
    }));
  };

  const handleClearAnswer = () => {
    const currentQ = questions[currentIndex];
    if (!currentQ) return;
    setAnswers((prev) => {
      const copy = { ...prev };
      delete copy[currentQ.id];
      return copy;
    });
  };

  const submitAssessment = async () => {
    if (!session) return;
    setShowConfirmModal(false);
    setStage('submitting');

    try {
      const payload = {
        applicationId: session.applicationId,
        candidateId: session.candidateId,
        answers: questions.map((q) => ({
          questionId: q.id,
          selectedAnswer: answers[q.id] || '',
        })),
      };

      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.message ?? 'Submission was rejected by the evaluation engine.');
        setStage('error');
        return;
      }

      setSubmissionId(data.submissionId);
      setStage('submitted');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Network error occurred while submitting your assessment.',
      );
      setStage('error');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col justify-between selection:bg-[var(--color-accent)] selection:text-[var(--color-heading)]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white shadow-sm font-semibold">
              Z
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-[var(--color-heading)]">
                Zetheta Assessment Engine
              </span>
              <span className="hidden sm:inline-block sm:ml-2 pl-2 border-l border-[var(--color-border)] text-xs text-[var(--color-muted)]">
                Secure Evaluation Session
              </span>
            </div>
          </div>

          {stage === 'active' ? (
            <div className="flex items-center gap-4">
              <div className="hidden sm:block text-right">
                <p className="text-xs font-semibold text-[var(--color-heading)]">
                  Progress: {answeredCount} / {totalQuestions}
                </p>
                <p className="text-[11px] text-[var(--color-muted)]">
                  {Math.round((answeredCount / Math.max(1, totalQuestions)) * 100)}% complete
                </p>
              </div>
              <Badge tone={isComplete ? 'success' : 'warning'} size="md">
                {isComplete ? 'All Answered' : `${totalQuestions - answeredCount} Remaining`}
              </Badge>
            </div>
          ) : session ? (
            <Badge tone="info" size="sm">
              Session Active
            </Badge>
          ) : null}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 sm:px-6 lg:px-8">
        {/* STAGE 1: VERIFYING TOKEN */}
        {stage === 'verifying' && (
          <div className="py-16 max-w-md mx-auto text-center space-y-4">
            <Card className="p-8">
              <LoadingIndicator size="lg" text="Verifying session authorization..." />
              <p className="text-xs text-[var(--color-muted)] mt-2">
                Validating transition signature and atomic nonce with the authentication cluster.
              </p>
            </Card>
          </div>
        )}

        {/* STAGE 2: ERROR SCREEN */}
        {stage === 'error' && (
          <div className="py-10 max-w-lg mx-auto">
            <Card className="p-8 space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-danger)]/10 text-[var(--color-danger)]">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight text-[var(--color-heading)]">
                  Session Issue Detected
                </h2>
                <p className="text-xs text-[var(--color-muted)] leading-relaxed">{errorMessage}</p>
              </div>

              <div className="pt-3 border-t border-[var(--color-border-subtle)] flex flex-col gap-2">
                <Button
                  onClick={() => window.location.assign(candidatePortalUrl)}
                  className="w-full"
                >
                  Return to Candidate Portal
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.location.reload()}
                  className="text-xs"
                >
                  Retry Connection
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* STAGE 3: INSTRUCTIONS SCREEN */}
        {stage === 'instructions' && (
          <div className="py-6 max-w-2xl mx-auto space-y-6">
            <Card className="p-8 space-y-6">
              <div className="space-y-2 border-b border-[var(--color-border-subtle)] pb-5">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--color-surface-2)] text-[var(--color-primary)] text-xs font-semibold">
                  Assessment Overview
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--color-heading)]">
                  Technical Engineering Evaluation
                </h1>
                <p className="text-xs text-[var(--color-muted)]">
                  Session bound to Application ID:{' '}
                  <code className="font-mono">{session?.applicationId}</code>
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4 space-y-1">
                  <p className="font-bold text-[var(--color-heading)]">Total Questions</p>
                  <p className="text-2xl font-extrabold text-[var(--color-primary)]">
                    {questions.length}
                  </p>
                  <p className="text-[var(--color-muted)]">Multiple-choice engineering questions</p>
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4 space-y-1">
                  <p className="font-bold text-[var(--color-heading)]">Scoring Policy</p>
                  <p className="text-2xl font-extrabold text-[var(--color-primary)]">100%</p>
                  <p className="text-[var(--color-muted)]">
                    Deterministic score calculation by worker
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 text-xs text-[var(--color-body)] leading-relaxed">
                <p className="font-bold text-[var(--color-heading)] uppercase tracking-wider text-[11px]">
                  Before You Begin:
                </p>
                <ul className="space-y-2 list-disc list-inside">
                  <li>You can navigate back and forth between questions at any time.</li>
                  <li>Use the Question Navigator on desktop to quickly jump between questions.</li>
                  <li>Keyboard shortcuts: 1-4 to select answers, Left/Right arrows to navigate.</li>
                  <li>Once you click &quot;Submit Assessment&quot;, your responses are locked and queued for evaluation.</li>
                </ul>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.location.assign(candidatePortalUrl)}
                >
                  Cancel & Exit
                </Button>
                <Button size="lg" onClick={() => setStage('active')} className="shadow-sm">
                  Begin Assessment →
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* STAGE 4: ACTIVE ASSESSMENT INTERFACE */}
        {stage === 'active' && questions.length > 0 && (
          <div className="space-y-6">
            {/* Top Slim Progress Strip */}
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-xs">
              <ProgressBar
                value={answeredCount}
                max={totalQuestions}
                label={`Progress: Question ${currentIndex + 1} of ${totalQuestions}`}
                showPercentage={true}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-4 items-start">
              {/* Main Question Area (3 Cols) */}
              <div className="lg:col-span-3 space-y-6">
                {questions[currentIndex] ? (
                  <QuestionCard
                    questionNumber={currentIndex + 1}
                    questionText={questions[currentIndex].questionText}
                    options={questions[currentIndex].options}
                    selectedOptionId={answers[questions[currentIndex].id]}
                    onSelectOption={handleSelectOption}
                  />
                ) : null}

                {/* Bottom Navigation Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-xs">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={currentIndex === 0}
                      onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                      aria-label="Previous question"
                    >
                      ← Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={currentIndex === totalQuestions - 1}
                      onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                      aria-label="Next question"
                    >
                      Next →
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    {answers[questions[currentIndex]?.id] ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleClearAnswer}
                        className="text-xs text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                      >
                        Clear Choice
                      </Button>
                    ) : null}

                    <Button
                      variant={isComplete ? 'primary' : 'accent'}
                      size="md"
                      onClick={() => setShowConfirmModal(true)}
                      className="shadow-sm font-bold"
                    >
                      Review & Submit
                    </Button>
                  </div>
                </div>
              </div>

              {/* Sidebar Navigator (1 Col) */}
              <div className="lg:col-span-1 space-y-4">
                <AssessmentNavigator
                  items={paletteItems}
                  currentIndex={currentIndex}
                  onNavigate={(idx) => setCurrentIndex(idx)}
                />

                <Card className="p-4 text-xs space-y-2 bg-[var(--color-surface-2)]/60">
                  <p className="font-bold text-[var(--color-heading)]">Keyboard Shortcuts</p>
                  <p className="text-[var(--color-muted)]">
                    <kbd className="px-1.5 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-[10px]">
                      1
                    </kbd>
                    -
                    <kbd className="px-1.5 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-[10px]">
                      4
                    </kbd>{' '}
                    Select options
                  </p>
                  <p className="text-[var(--color-muted)]">
                    <kbd className="px-1.5 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-[10px]">
                      ←
                    </kbd>{' '}
                    <kbd className="px-1.5 py-0.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-[10px]">
                      →
                    </kbd>{' '}
                    Navigate questions
                  </p>
                </Card>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 5: SUBMITTING STATE */}
        {stage === 'submitting' && (
          <div className="py-16 max-w-md mx-auto text-center">
            <Card className="p-8 space-y-4">
              <LoadingIndicator size="lg" text="Queueing assessment for evaluation..." />
              <p className="text-xs text-[var(--color-muted)]">
                Your responses are being cryptographically verified and sent to the BullMQ evaluation cluster.
              </p>
            </Card>
          </div>
        )}

        {/* STAGE 6: SUBMISSION SUCCESS SCREEN */}
        {stage === 'submitted' && (
          <div className="py-12 max-w-lg mx-auto text-center space-y-6">
            <Card className="p-8 sm:p-10 space-y-6 shadow-sm">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--color-success)]/10 text-[var(--color-success)]">
                <svg
                  className="h-8 w-8"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-[var(--color-heading)] sm:text-3xl">
                  Assessment Submitted
                </h1>
                <p className="text-sm text-[var(--color-muted)] leading-relaxed">
                  Thank you! Your responses have been securely queued. The Zetheta evaluation engine will
                  process your results deterministically.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4 text-left text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted)]">Submission ID:</span>
                  <span className="font-mono font-semibold text-[var(--color-heading)] truncate max-w-[200px]">
                    {submissionId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted)]">Application ID:</span>
                  <span className="font-mono text-[var(--color-heading)] truncate max-w-[200px]">
                    {session?.applicationId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted)]">Completed At:</span>
                  <span className="text-[var(--color-heading)]">
                    {new Date().toLocaleTimeString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted)]">Questions Submitted:</span>
                  <span className="font-semibold text-[var(--color-heading)]">
                    {answeredCount} of {totalQuestions}
                  </span>
                </div>
              </div>

              <Button
                size="lg"
                onClick={() => window.location.assign(candidatePortalUrl)}
                className="w-full shadow-sm"
              >
                Return to Candidate Portal
              </Button>
            </Card>
          </div>
        )}
      </main>

      {/* Confirmation Dialog before Submitting */}
      <ConfirmationDialog
        open={showConfirmModal}
        title="Ready to Submit Assessment?"
        message={
          isComplete
            ? `You have answered all ${totalQuestions} questions. Once submitted, your answers will be finalized and graded by the evaluation worker.`
            : `Warning: You have only answered ${answeredCount} of ${totalQuestions} questions (${totalQuestions - answeredCount} unanswered). Unanswered questions will receive 0 points. Are you sure you want to submit?`
        }
        confirmLabel="Yes, Submit Now"
        cancelLabel="Continue Reviewing"
        tone={isComplete ? 'primary' : 'danger'}
        onConfirm={submitAssessment}
        onCancel={() => setShowConfirmModal(false)}
      />

      {/* Footer */}
      <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] py-4 px-4 text-center text-xs text-[var(--color-muted)]">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span>&copy; {new Date().getFullYear()} Zetheta Evaluation Engine</span>
          <span className="text-[11px]">WCAG Compliant Assessment Interface</span>
        </div>
      </footer>
    </div>
  );
}
