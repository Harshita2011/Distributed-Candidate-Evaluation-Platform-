'use client';

import { useState } from 'react';
import { Alert, AppShell, Button, Card, Input } from '@zetheta/ui';

export default function EmployerLoginPage() {
  const [email, setEmail] = useState('employer@zetheta.dev');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const login = async () => {
    setMessage('');
    const response = await fetch('/api/employer-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.message ?? 'Login failed');
      return;
    }

    document.cookie = `employer_token=${encodeURIComponent(data.accessToken)}; Path=/; Max-Age=3600; SameSite=Lax`;
    window.location.assign('/');
  };

  return (
    <AppShell title="Employer Login" subtitle="Authenticated employer-only access.">
      <Card className="mx-auto max-w-md space-y-3">
        <Input aria-label="Employer email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input
          type="password"
          aria-label="Employer password"
          placeholder="Employer password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button onClick={login}>Sign In</Button>
        {message ? <Alert tone="danger">{message}</Alert> : null}
      </Card>
    </AppShell>
  );
}
