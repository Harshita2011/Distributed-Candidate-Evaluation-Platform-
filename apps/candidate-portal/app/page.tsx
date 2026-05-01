'use client';

import { useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Alert, AppShell, Button, Card, Input } from '@zetheta/ui';
import type { AsyncState, StatusTone } from '@zetheta/ui';
import { canStartAssessment } from './state';

const gatewayUrl = process.env.NEXT_PUBLIC_API_GATEWAY_URL ?? 'http://localhost:4000';
const assessmentUrl = process.env.NEXT_PUBLIC_ASSESSMENT_URL ?? 'http://localhost:3002';

type AuthState = {
  accessToken: string;
  candidateId: string;
  email: string;
  name: string;
};

export default function HomePage() {
  const [email, setEmail] = useState('candidate@zetheta.dev');
  const [name, setName] = useState('Sample Candidate');
  const [password, setPassword] = useState('Password@123');
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [message, setMessage] = useState('');
  const [asyncState, setAsyncState] = useState<AsyncState>('idle');
  const [tone, setTone] = useState<StatusTone>('neutral');

  const isAuthed = useMemo(() => Boolean(auth?.accessToken), [auth]);
  const loading = asyncState === 'loading';

  const setStatusMessage = (value: string, nextTone: StatusTone) => {
    setMessage(value);
    setTone(nextTone);
  };

  const register = async () => {
    setAsyncState('loading');
    setStatusMessage('Creating your account...', 'info');
    try {
      const response = await fetch(`${gatewayUrl}/candidate/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Registration failed');
      setAuth(data);
      setStatusMessage('Registration successful. You are logged in.', 'success');
      setAsyncState('success');
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Registration failed', 'danger');
      setAsyncState('error');
    } finally {
      setTimeout(() => setAsyncState('idle'), 300);
    }
  };

  const login = async () => {
    setAsyncState('loading');
    setStatusMessage('Authenticating...', 'info');
    try {
      const response = await fetch(`${gatewayUrl}/candidate/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Login failed');
      setAuth(data);
      setStatusMessage('Login successful.', 'success');
      setAsyncState('success');
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Login failed', 'danger');
      setAsyncState('error');
    } finally {
      setTimeout(() => setAsyncState('idle'), 300);
    }
  };

  const startAssessment = async () => {
    if (!auth) return;

    setAsyncState('loading');
    setStatusMessage('Preparing secure transition...', 'info');

    try {
      const sessionId = uuidv4();
      const response = await fetch(`${gatewayUrl}/candidate/transition-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.accessToken}`,
        },
        body: JSON.stringify({ candidateId: auth.candidateId, sessionId }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Unable to start assessment');

      setStatusMessage('Transition token generated. Redirecting to assessment...', 'success');
      setAsyncState('success');
      const redirectUrl = `${assessmentUrl}?token=${encodeURIComponent(data.token)}`;
      window.location.assign(redirectUrl);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to start assessment', 'danger');
      setAsyncState('error');
    } finally {
      setTimeout(() => setAsyncState('idle'), 300);
    }
  };

  return (
    <AppShell
      title="Candidate Portal"
      subtitle="Secure registration, login, and one-time assessment transition with clear real-time feedback."
    >
      <Card className="mx-auto max-w-2xl space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium">Name</label>
          <Input
            value={name}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
            aria-label="Candidate name"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Email</label>
          <Input
            value={email}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setEmail(event.target.value)}
            aria-label="Candidate email"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Password</label>
          <Input
            type="password"
            value={password}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setPassword(event.target.value)}
            aria-label="Candidate password"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <Button onClick={register} disabled={loading}>
            Register
          </Button>
          <Button variant="secondary" onClick={login} disabled={loading}>
            Login
          </Button>
          <Button variant="accent" onClick={startAssessment} disabled={!canStartAssessment(isAuthed, loading)}>
            Start Assessment
          </Button>
        </div>

        {auth ? (
          <p className="text-sm text-emerald-700" aria-live="polite">
            Logged in as {auth.name} ({auth.email})
          </p>
        ) : null}

        {message ? <Alert tone={tone}>{message}</Alert> : null}
      </Card>
    </AppShell>
  );
}
