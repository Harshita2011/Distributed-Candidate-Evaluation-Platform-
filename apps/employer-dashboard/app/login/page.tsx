'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Alert, Button, Card, Input, PasswordInput } from '@zetheta/ui';

export default function EmployerLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setMessage('Please enter your employer email and password.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const response = await fetch('/api/employer-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.message ?? 'Invalid email or password.');
        return;
      }

      window.location.assign('/');
    } catch {
      setMessage('Unable to connect to the authentication service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col justify-between selection:bg-[var(--color-accent)] selection:text-[var(--color-heading)]">
      {/* Slim Top Bar */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white shadow-sm font-semibold">
              Z
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-[var(--color-heading)]">
                Zetheta
              </span>
              <span className="ml-2 pl-2 border-l border-[var(--color-border)] text-xs text-[var(--color-muted)] hidden sm:inline-block">
                Recruitment Analytics
              </span>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--color-surface-2)] text-[var(--color-primary)]">
            Restricted Access
          </span>
        </div>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-7 sm:p-9 space-y-6 shadow-sm border-[var(--color-border)]">
          <div className="space-y-1.5 text-center">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-[var(--color-surface-2)] text-[var(--color-primary)] font-bold text-xl mx-auto mb-2">
              🔒
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
              Employer Sign In
            </h1>
            <p className="text-xs text-[var(--color-muted)]">
              Access real-time funnel analytics, scoring pipelines, and evaluation queues.
            </p>
          </div>

          {message ? (
            <Alert tone="danger" onDismiss={() => setMessage('')}>
              {message}
            </Alert>
          ) : null}

          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Employer Email"
              type="email"
              name="email"
              autoComplete="username"
              placeholder="recruiter@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />

            <PasswordInput
              label="Password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your employer password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
            />

            <Button type="submit" size="md" className="w-full mt-2" loading={loading}>
              Sign In to Dashboard
            </Button>
          </form>

          <div className="pt-4 border-t border-[var(--color-border-subtle)] text-center text-[11px] text-[var(--color-muted)]">
            Protected by server-side HttpOnly cookie sessions and role authorization.
          </div>
        </Card>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] py-4 px-4 text-center text-xs text-[var(--color-muted)]">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span>&copy; {new Date().getFullYear()} Zetheta Recruitment Analytics</span>
          <span className="text-[11px]">Authorized Personnel Only</span>
        </div>
      </footer>
    </div>
  );
}
