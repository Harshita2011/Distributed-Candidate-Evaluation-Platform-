'use client';

import { useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  LoadingIndicator,
  Modal,
  NavigationBar,
  PasswordInput,
  UserAvatar,
} from '@zetheta/ui';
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

type ViewMode = 'welcome' | 'login' | 'register' | 'dashboard';

export default function CandidatePortalPage() {
  const [view, setView] = useState<ViewMode>('welcome');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [auth, setAuth] = useState<AuthState | null>(null);

  const [message, setMessage] = useState('');
  const [asyncState, setAsyncState] = useState<AsyncState>('idle');
  const [tone, setTone] = useState<StatusTone>('neutral');
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [transitionStep, setTransitionStep] = useState('');

  const isAuthed = useMemo(() => Boolean(auth?.accessToken), [auth]);
  const loading = asyncState === 'loading';

  const setStatus = (msg: string, nextTone: StatusTone) => {
    setMessage(msg);
    setTone(nextTone);
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setStatus('Please fill in all required fields.', 'danger');
      return;
    }
    if (password !== confirmPassword) {
      setStatus('Passwords do not match. Please verify.', 'danger');
      return;
    }
    if (password.length < 8) {
      setStatus('Password must be at least 8 characters long.', 'danger');
      return;
    }

    setAsyncState('loading');
    setStatus('Creating your candidate profile...', 'info');

    try {
      const response = await fetch(`${gatewayUrl}/candidate/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, name: name.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Registration failed');

      setAuth(data);
      setView('dashboard');
      setStatus('Registration successful! Welcome to your assessment portal.', 'success');
      setAsyncState('success');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Registration failed', 'danger');
      setAsyncState('error');
    } finally {
      setTimeout(() => setAsyncState('idle'), 400);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setStatus('Please provide your email and password.', 'danger');
      return;
    }

    setAsyncState('loading');
    setStatus('Authenticating your credentials...', 'info');

    try {
      const response = await fetch(`${gatewayUrl}/candidate/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Login failed');

      setAuth(data);
      setView('dashboard');
      setStatus('Signed in successfully.', 'success');
      setAsyncState('success');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Invalid email or password', 'danger');
      setAsyncState('error');
    } finally {
      setTimeout(() => setAsyncState('idle'), 400);
    }
  };

  const handleLogout = () => {
    setAuth(null);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setName('');
    setMessage('');
    setView('welcome');
  };

  const startAssessment = async () => {
    if (!auth) return;

    setIsTransitioning(true);
    setTransitionStep('Generating single-use transition token...');
    setAsyncState('loading');
    setStatus('', 'neutral');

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
      if (!response.ok) throw new Error(data.message ?? 'Unable to generate transition token');

      setTransitionStep('Authorizing session and transferring to Assessment Engine...');
      const redirectUrl = `${assessmentUrl}?token=${encodeURIComponent(data.token)}`;

      // Brief delay to allow candidate to see verified transition state
      setTimeout(() => {
        window.location.assign(redirectUrl);
      }, 700);
    } catch (error) {
      setIsTransitioning(false);
      setStatus(
        error instanceof Error ? error.message : 'Unable to start assessment transition',
        'danger',
      );
      setAsyncState('error');
    } finally {
      setTimeout(() => setAsyncState('idle'), 500);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col justify-between selection:bg-[var(--color-accent)] selection:text-[var(--color-heading)]">
      {/* Top Navigation */}
      <NavigationBar
        brandName="Zetheta"
        tagline="Candidate Evaluation Platform"
        userMenu={
          isAuthed && auth ? (
            <div className="flex items-center gap-3">
              <UserAvatar name={auth.name} size="sm" />
              <div className="hidden sm:block text-left text-xs">
                <p className="font-bold text-[var(--color-heading)] leading-none">{auth.name}</p>
                <p className="text-[var(--color-muted)] text-[11px] mt-0.5">{auth.email}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={handleLogout} className="ml-2">
                Sign Out
              </Button>
            </div>
          ) : view !== 'welcome' ? (
            <div className="flex items-center gap-2">
              <Button
                variant={view === 'login' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => {
                  setView('login');
                  setMessage('');
                }}
              >
                Sign In
              </Button>
              <Button
                variant={view === 'register' ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => {
                  setView('register');
                  setMessage('');
                }}
              >
                Create Account
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setView('login');
                  setMessage('');
                }}
              >
                Sign In
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setView('register');
                  setMessage('');
                }}
              >
                Create Account
              </Button>
            </div>
          )
        }
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
        {/* VIEW 1: WELCOME / LANDING */}
        {view === 'welcome' && (
          <div className="py-6 sm:py-12 max-w-4xl mx-auto space-y-12">
            <div className="text-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-primary)] shadow-xs">
                <span className="h-2 w-2 rounded-full bg-[var(--color-primary)]" />
                Technical Candidate Evaluation
              </div>

              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[var(--color-heading)] leading-[1.15]">
                Your next opportunity starts here.
              </h1>

              <p className="text-base sm:text-lg text-[var(--color-body)] max-w-2xl mx-auto leading-relaxed">
                Take fair, objective, and distributed engineering evaluations. Demonstrate your
                skills through real-world technical assessments designed by premier engineering
                organizations.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-3">
                <Button
                  size="lg"
                  onClick={() => {
                    setView('register');
                    setMessage('');
                  }}
                  className="shadow-md"
                >
                  Create Candidate Account
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    setView('login');
                    setMessage('');
                  }}
                >
                  Sign In to Assessment
                </Button>
              </div>
            </div>

            {/* Evaluation Process Overview */}
            <div className="grid gap-6 md:grid-cols-3 pt-6 border-t border-[var(--color-border)]">
              <Card className="p-6 space-y-3 bg-[var(--color-surface)]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-surface-2)] text-[var(--color-primary)] font-bold">
                  1
                </div>
                <h3 className="font-bold text-base text-[var(--color-heading)]">
                  Verified Candidate Profile
                </h3>
                <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                  Sign in or register your profile securely with encrypted credentials and session
                  isolation.
                </p>
              </Card>

              <Card className="p-6 space-y-3 bg-[var(--color-surface)]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-surface-2)] text-[var(--color-primary)] font-bold">
                  2
                </div>
                <h3 className="font-bold text-base text-[var(--color-heading)]">
                  Atomic Assessment Transition
                </h3>
                <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                  Single-use transition tokens securely hand you off to the focused, distraction-free
                  assessment engine.
                </p>
              </Card>

              <Card className="p-6 space-y-3 bg-[var(--color-surface)]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-surface-2)] text-[var(--color-primary)] font-bold">
                  3
                </div>
                <h3 className="font-bold text-base text-[var(--color-heading)]">
                  Objective Evaluation
                </h3>
                <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                  Deterministic, transactional scoring processes your submission reliably through
                  distributed workers.
                </p>
              </Card>
            </div>
          </div>
        )}

        {/* VIEW 2: LOGIN */}
        {view === 'login' && (
          <div className="py-6 sm:py-10 max-w-md mx-auto space-y-6">
            <Card className="p-7 sm:p-8 space-y-5 shadow-sm">
              <div className="space-y-1.5 text-center">
                <h2 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
                  Welcome Back
                </h2>
                <p className="text-xs text-[var(--color-muted)]">
                  Enter your credentials to access your technical evaluation portal.
                </p>
              </div>

              {message ? (
                <Alert tone={tone} onDismiss={() => setMessage('')}>
                  {message}
                </Alert>
              ) : null}

              <form onSubmit={handleLogin} className="space-y-4">
                <Input
                  label="Email Address"
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />

                <PasswordInput
                  label="Password"
                  name="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                />

                <Button type="submit" size="md" className="w-full mt-2" loading={loading}>
                  Sign In to Portal
                </Button>
              </form>

              <div className="pt-4 border-t border-[var(--color-border-subtle)] text-center text-xs space-y-2">
                <p className="text-[var(--color-muted)]">
                  Don&apos;t have an account yet?{' '}
                  <button
                    onClick={() => {
                      setView('register');
                      setMessage('');
                    }}
                    className="font-semibold text-[var(--color-primary)] hover:underline"
                  >
                    Create Account
                  </button>
                </p>
                <p>
                  <button
                    onClick={() => {
                      setView('welcome');
                      setMessage('');
                    }}
                    className="text-[var(--color-muted)] hover:text-[var(--color-heading)] text-xs"
                  >
                    ← Back to Introduction
                  </button>
                </p>
              </div>
            </Card>
          </div>
        )}

        {/* VIEW 3: REGISTRATION */}
        {view === 'register' && (
          <div className="py-6 sm:py-10 max-w-md mx-auto space-y-6">
            <Card className="p-7 sm:p-8 space-y-5 shadow-sm">
              <div className="space-y-1.5 text-center">
                <h2 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
                  Create Account
                </h2>
                <p className="text-xs text-[var(--color-muted)]">
                  Register your candidate profile to begin technical assessment.
                </p>
              </div>

              {message ? (
                <Alert tone={tone} onDismiss={() => setMessage('')}>
                  {message}
                </Alert>
              ) : null}

              <form onSubmit={handleRegister} className="space-y-4">
                <Input
                  label="Full Name"
                  type="text"
                  name="name"
                  autoComplete="name"
                  placeholder="e.g. Alex Morgan"
                  value={name}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                  disabled={loading}
                  required
                />

                <Input
                  label="Email Address"
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="alex.morgan@example.com"
                  value={email}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />

                <PasswordInput
                  label="Password"
                  name="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                />

                <PasswordInput
                  label="Confirm Password"
                  name="confirmPassword"
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setConfirmPassword(e.target.value)}
                  disabled={loading}
                  required
                />

                <Button type="submit" size="md" className="w-full mt-2" loading={loading}>
                  Complete Registration
                </Button>
              </form>

              <div className="pt-4 border-t border-[var(--color-border-subtle)] text-center text-xs space-y-2">
                <p className="text-[var(--color-muted)]">
                  Already have an account?{' '}
                  <button
                    onClick={() => {
                      setView('login');
                      setMessage('');
                    }}
                    className="font-semibold text-[var(--color-primary)] hover:underline"
                  >
                    Sign In
                  </button>
                </p>
                <p>
                  <button
                    onClick={() => {
                      setView('welcome');
                      setMessage('');
                    }}
                    className="text-[var(--color-muted)] hover:text-[var(--color-heading)] text-xs"
                  >
                    ← Back to Introduction
                  </button>
                </p>
              </div>
            </Card>
          </div>
        )}

        {/* VIEW 4: CANDIDATE DASHBOARD */}
        {view === 'dashboard' && auth && (
          <div className="max-w-3xl mx-auto space-y-6 py-4">
            {message ? (
              <Alert tone={tone} onDismiss={() => setMessage('')}>
                {message}
              </Alert>
            ) : null}

            {/* Candidate Welcome Banner */}
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                    Active Assessment Session
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
                    Welcome, {auth.name}
                  </h2>
                  <p className="text-xs text-[var(--color-muted)]">
                    Candidate ID: <code className="font-mono text-[11px]">{auth.candidateId}</code>
                  </p>
                </div>
                <Badge tone="info" size="md">
                  Ready to Start
                </Badge>
              </div>
            </div>

            {/* Assessment Details & Instructions */}
            <Card className="p-6 sm:p-8 space-y-6">
              <div className="border-b border-[var(--color-border-subtle)] pb-4">
                <h3 className="text-lg font-bold text-[var(--color-heading)]">
                  Software Engineering Assessment
                </h3>
                <p className="text-xs text-[var(--color-muted)] mt-1">
                  Comprehensive technical evaluation covering architecture, algorithms, and distributed systems.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4">
                  <p className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wider">
                    Assessment Structure
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-heading)]">
                    Multiple Choice & Technical Concepts
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    Navigate freely between questions before final submission.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-4">
                  <p className="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wider">
                    Evaluation Policy
                  </p>
                  <p className="mt-1 text-sm font-bold text-[var(--color-heading)]">
                    Single Attempt / Atomic Scoring
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    Answers are locked and evaluated once submitted.
                  </p>
                </div>
              </div>

              {/* Instructions checklist */}
              <div className="space-y-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 text-xs text-[var(--color-body)]">
                <p className="font-bold text-[var(--color-heading)]">Important Guidelines:</p>
                <ul className="space-y-2 list-disc list-inside">
                  <li>Ensure a stable network connection before starting.</li>
                  <li>Clicking &quot;Start Assessment&quot; issues a single-use transition token valid for 60 seconds.</li>
                  <li>You will be seamlessly transferred to the dedicated assessment environment.</li>
                </ul>
              </div>

              {/* CTA Action */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-xs text-[var(--color-muted)]">
                  Ready to proceed with your evaluation?
                </p>
                <Button
                  size="lg"
                  onClick={startAssessment}
                  disabled={!canStartAssessment(isAuthed, loading)}
                  loading={loading}
                  className="w-full sm:w-auto shadow-sm"
                >
                  Start Assessment Now →
                </Button>
              </div>
            </Card>
          </div>
        )}
      </main>

      {/* Transition Modal */}
      <Modal
        open={isTransitioning}
        onClose={() => {}}
        title="Connecting to Assessment Engine"
      >
        <div className="py-4 space-y-4 text-center">
          <LoadingIndicator size="lg" text={transitionStep} />
          <p className="text-xs text-[var(--color-muted)] max-w-xs mx-auto">
            Establishing verified, replay-protected assessment session. Please do not close or refresh your browser.
          </p>
        </div>
      </Modal>

      {/* Footer */}
      <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] py-6 px-4 text-center text-xs text-[var(--color-muted)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>&copy; {new Date().getFullYear()} Zetheta Platform. All rights reserved.</span>
          <span className="text-[11px]">Secure Distributed Candidate Evaluation Engine</span>
        </div>
      </footer>
    </div>
  );
}
