'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { io } from 'socket.io-client';
import { Alert, AppShell, Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '@zetheta/ui';
import type { StatusTone } from '@zetheta/ui';
import { sortCandidates } from './state';

const configuredGatewayUrl = process.env.NEXT_PUBLIC_API_GATEWAY_URL?.trim();
const gatewayUrl =
  configuredGatewayUrl && configuredGatewayUrl.length > 0
    ? configuredGatewayUrl.replace(/\/$/, '')
    : 'http://localhost:4000';
const getEmployerToken = (): string | null => {
  const tokenPair = document.cookie
    .split('; ')
    .find((part) => part.startsWith('employer_token='));
  if (!tokenPair) return null;
  return decodeURIComponent(tokenPair.split('=')[1]);
};

type CandidateRow = {
  candidateId: string;
  email: string;
  name: string;
  status: 'APPLIED' | 'ATTEMPTED' | 'EVALUATED';
  applicationId?: string;
  applicationStatus?: string;
  score?: number | null;
  percentage?: number | null;
};

type Funnel = {
  applied: number;
  attempted: number;
  evaluated: number;
};
type DlqItem = {
  id: string;
  submissionId: string;
  applicationId: string;
  candidateId: string;
  failureReason: string;
  retryCount: number;
  nextRetryAt: string;
  createdAt: string;
};

type SortKey = 'name' | 'status' | 'score';

function statusTone(status: CandidateRow['status']): StatusTone {
  if (status === 'EVALUATED') return 'success';
  if (status === 'ATTEMPTED') return 'warning';
  return 'info';
}

export default function DashboardPage() {
  const [funnel, setFunnel] = useState<Funnel>({ applied: 0, attempted: 0, evaluated: 0 });
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [events, setEvents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('status');
  const [dlqItems, setDlqItems] = useState<DlqItem[]>([]);

  const load = useCallback(async () => {
    const token = getEmployerToken();
    if (!token) {
      window.location.assign('/login');
      return;
    }

    setRefreshing(true);
    setError('');
    try {
      const [funnelRes, candidatesRes, dlqRes] = await Promise.all([
        fetch(`${gatewayUrl}/employer/funnel`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(
          `${gatewayUrl}/employer/candidates?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        ),
        fetch(`${gatewayUrl}/employer/dlq?limit=20`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (!funnelRes.ok || !candidatesRes.ok || !dlqRes.ok) {
        throw new Error('Unable to fetch dashboard data');
      }

      setFunnel(await funnelRes.json());
      setCandidates(await candidatesRes.json());
      setDlqItems(await dlqRes.json());
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const token = getEmployerToken();
    if (!token) {
      window.location.assign('/login');
      return;
    }
    const socket = io(`${gatewayUrl}/events`, {
      transports: ['websocket'],
      auth: { token },
    });

    const onEvent = (name: string, tone: string) => (payload: Record<string, unknown>) => {
      const eventString = `${tone}|${name}: ${JSON.stringify(payload)}`;
      setEvents((prev) => [eventString, ...prev].slice(0, 20));
      void load();
    };

    socket.on('candidate_submitted', onEvent('candidate_submitted', 'info'));
    socket.on('evaluation_completed', onEvent('evaluation_completed', 'success'));
    socket.on('candidate_status_changed', onEvent('candidate_status_changed', 'warning'));
    socket.on('connect_error', () => setError('Live event stream disconnected. Retrying...'));

    return () => {
      socket.disconnect();
    };
  }, [load]);

  const counters = useMemo(() => {
    const total = Math.max(funnel.applied, 1);
    return [
      { label: 'Applied', value: funnel.applied, tone: 'info' as const, pct: (funnel.applied / total) * 100 },
      { label: 'Attempted', value: funnel.attempted, tone: 'warning' as const, pct: (funnel.attempted / total) * 100 },
      { label: 'Evaluated', value: funnel.evaluated, tone: 'success' as const, pct: (funnel.evaluated / total) * 100 },
    ];
  }, [funnel]);

  const sortedCandidates = useMemo(() => {
    return sortCandidates(candidates, sortKey);
  }, [candidates, sortKey]);

  return (
    <AppShell title="Employer Dashboard" subtitle="Realtime funnel visibility, candidate tracking, and event-based refreshes.">
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <section className="grid gap-4 md:grid-cols-3" aria-label="Funnel overview">
        {counters.map((counter) => (
          <Card key={counter.label}>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-600">{counter.label}</p>
              <Badge tone={counter.tone}>{counter.pct.toFixed(0)}%</Badge>
            </div>
            <p className="mt-2 text-3xl font-semibold">{counter.value}</p>
            <div className="mt-3 h-2 w-full rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full bg-[var(--color-primary)] transition-all"
                style={{ width: `${Math.max(6, counter.pct)}%` }}
              />
            </div>
          </Card>
        ))}
      </section>

      <Card className="mt-6">
        <div className="sticky top-2 z-10 rounded-xl bg-white/95 pb-3 backdrop-blur">
          <div className="grid gap-3 md:grid-cols-4">
            <Input
              placeholder="Search by name or email"
              value={search}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
              aria-label="Search candidates"
            />
            <Select
              value={status}
              onChange={(event: ChangeEvent<HTMLSelectElement>) => setStatus(event.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              <option value="APPLIED">Applied</option>
              <option value="ATTEMPTED">Attempted</option>
              <option value="EVALUATED">Evaluated</option>
            </Select>
            <Select
              value={sortKey}
              onChange={(event: ChangeEvent<HTMLSelectElement>) => setSortKey(event.target.value as SortKey)}
              aria-label="Sort candidates"
            >
              <option value="status">Sort by status</option>
              <option value="score">Sort by score</option>
              <option value="name">Sort by name</option>
            </Select>
            <Button onClick={() => void load()} disabled={refreshing}>
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                document.cookie = 'employer_token=; Path=/; Max-Age=0; SameSite=Lax';
                window.location.assign('/login');
              }}
            >
              Logout
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Last updated: {lastUpdated || 'pending'} </p>
        </div>

        {loading ? (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : sortedCandidates.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="No candidates found" description="Try a different search term or clear your status filter." />
          </div>
        ) : (
          <>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-slate-600">
                    <th className="p-2">Name</th>
                    <th className="p-2">Email</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Score</th>
                    <th className="p-2">Percentage</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedCandidates.map((candidate) => (
                    <tr key={candidate.candidateId} className="border-b border-slate-100">
                      <td className="p-2">{candidate.name}</td>
                      <td className="p-2">{candidate.email}</td>
                      <td className="p-2">
                        <Badge tone={statusTone(candidate.status)}>{candidate.status}</Badge>
                      </td>
                      <td className="p-2">{candidate.score ?? '-'}</td>
                      <td className="p-2">
                        {candidate.percentage !== null && candidate.percentage !== undefined
                          ? `${candidate.percentage.toFixed(1)}%`
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid gap-3 md:hidden">
              {sortedCandidates.map((candidate) => (
                <div key={candidate.candidateId} className="rounded-xl border border-[var(--color-border)] bg-slate-50 p-3">
                  <div className="flex items-start justify-between">
                    <p className="font-semibold">{candidate.name}</p>
                    <Badge tone={statusTone(candidate.status)}>{candidate.status}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{candidate.email}</p>
                  <p className="mt-2 text-sm">
                    Score: <span className="font-medium">{candidate.score ?? '-'}</span> | Percentage:{' '}
                    <span className="font-medium">
                      {candidate.percentage !== null && candidate.percentage !== undefined
                        ? `${candidate.percentage.toFixed(1)}%`
                        : '-'}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <Card className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Live Events</h2>
          <Badge tone="neutral">{events.length} tracked</Badge>
        </div>
        <ul className="mt-3 space-y-2 text-xs text-slate-700" aria-live="polite">
          {events.map((event, idx) => {
            const [tone, rest] = event.split('|');
            return (
              <li key={`${event}-${idx}`} className="flex items-start gap-2 rounded-xl bg-slate-50 p-2">
                <Badge tone={(tone as StatusTone) || 'neutral'}>{tone || 'info'}</Badge>
                <span className="max-h-10 overflow-hidden">{rest || event}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Failed Evaluations (DLQ)</h2>
          <Button
            variant="secondary"
            onClick={async () => {
              const token = getEmployerToken();
              if (!token) return;
              await fetch(`${gatewayUrl}/employer/dlq/replay-all?limit=20`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
              });
              await load();
            }}
          >
            Replay all
          </Button>
        </div>

        {dlqItems.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">No failed evaluations waiting for replay.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {dlqItems.map((item) => (
              <div key={item.id} className="rounded-xl border border-[var(--color-border)] bg-slate-50 p-3">
                <p className="text-sm font-semibold">{item.applicationId}</p>
                <p className="text-xs text-slate-600">{item.failureReason}</p>
                <p className="text-xs text-slate-500">retries: {item.retryCount}</p>
                <Button
                  className="mt-2"
                  variant="secondary"
                  onClick={async () => {
                    const token = getEmployerToken();
                    if (!token) return;
                    await fetch(`${gatewayUrl}/employer/dlq/replay/${item.id}`, {
                      method: 'POST',
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    await load();
                  }}
                >
                  Replay
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
