'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert, AppShell, Badge, Button, Card, EmptyState, Skeleton } from '@zetheta/ui';
import type { StatusTone } from '@zetheta/ui';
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

export default function AssessmentPage() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('Verifying transition token...');
  const [messageTone, setMessageTone] = useState<StatusTone>('info');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token');
      if (!token) {
        setMessage('Missing transition token');
        setMessageTone('danger');
        setLoading(false);
        return;
      }

      const verifyRes = await fetch('/api/verify-transition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        setMessage(verifyData.message ?? 'Token verification failed');
        setMessageTone('danger');
        setLoading(false);
        return;
      }

      setSession(verifyData);
      const qRes = await fetch('/api/questions');
      const qData = await qRes.json();
      setQuestions(qData.questions ?? []);
      setMessage('Assessment ready. Submit once completed.');
      setMessageTone('success');
      setLoading(false);
    };

    void run();
  }, []);

  const canSubmit = useMemo(() => canSubmitAllQuestions(questions.length, Object.keys(answers).length), [answers, questions.length]);

  const submit = async () => {
    if (!session) return;

    const payload = {
      applicationId: session.applicationId,
      candidateId: session.candidateId,
      answers: questions.map((q) => ({ questionId: q.id, selectedAnswer: answers[q.id] })),
    };

    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      setMessage(data.message ?? 'Submission failed');
      setMessageTone('danger');
      return;
    }

    setMessage(`Submission queued. Submission ID: ${data.submissionId}`);
    setMessageTone('success');
  };

  return (
    <AppShell
      title="Assessment Engine"
      subtitle="Token-verified assessment experience with resilient async submission and clear candidate guidance."
    >
      <Alert tone={messageTone}>{message}</Alert>
      {loading ? (
        <section className="mt-6 space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </section>
      ) : questions.length === 0 ? (
        <section className="mt-6">
          <EmptyState title="No questions available" description="Question set is unavailable right now. Please try again shortly." />
        </section>
      ) : (
        <section className="mt-6 space-y-4" aria-live="polite">
          {questions.map((question, index) => (
            <Card key={question.id}>
              <div className="mb-2">
                <Badge tone="info">Question {index + 1}</Badge>
              </div>
              <h2 className="font-semibold text-lg">
                {index + 1}. {question.questionText}
              </h2>
              <div className="mt-3 grid gap-2">
                {question.options.map((option) => (
                  <label key={option.id} className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] p-3 text-sm">
                    <input
                      type="radio"
                      name={question.id}
                      value={option.id}
                      checked={answers[question.id] === option.id}
                      onChange={(event) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [question.id]: event.target.value,
                        }))
                      }
                    />
                    {option.id}. {option.text}
                  </label>
                ))}
              </div>
            </Card>
          ))}

          <Button disabled={!canSubmit} onClick={submit}>
            Submit Assessment
          </Button>
        </section>
      )}
    </AppShell>
  );
}
