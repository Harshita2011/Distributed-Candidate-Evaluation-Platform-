'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { io } from 'socket.io-client';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  EmptyState,
  Input,
  MetricCard,
  Modal,
  Pagination,
  ProgressBar,
  SectionHeader,
  Select,
  Skeleton,
  StatusIndicator,
  Table,
  Toast,
  UserAvatar,
} from '@zetheta/ui';
import type { StatusTone } from '@zetheta/ui';
import { sortCandidates } from './state';
import type { CandidateSortRow, SortKey } from './state';

const configuredGatewayUrl = process.env.NEXT_PUBLIC_API_GATEWAY_URL?.trim();
const gatewayUrl =
  configuredGatewayUrl && configuredGatewayUrl.length > 0
    ? configuredGatewayUrl.replace(/\/$/, '')
    : 'http://localhost:4000';

type CandidateRow = CandidateSortRow & {
  applicationId?: string;
  applicationStatus?: string;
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

type LiveEventItem = {
  id: string;
  name: string;
  tone: StatusTone;
  payload: Record<string, unknown>;
  timestamp: string;
};

type TabId = 'candidates' | 'activity' | 'dlq';

function statusBadgeTone(status: CandidateRow['status']): StatusTone {
  if (status === 'EVALUATED') return 'success';
  if (status === 'ATTEMPTED') return 'warning';
  return 'info';
}

export default function EmployerDashboardPage() {
  const [activeTab, setActiveTab] = useState<TabId>('candidates');
  const [funnel, setFunnel] = useState<Funnel>({ applied: 0, attempted: 0, evaluated: 0 });
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [dlqItems, setDlqItems] = useState<DlqItem[]>([]);
  const [events, setEvents] = useState<LiveEventItem[]>([]);

  // Filters & Sorting
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('status');

  // Pagination
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modals & Feedback
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateRow | null>(null);
  const [replayTarget, setReplayTarget] = useState<string | 'all' | null>(null);
  const [replayLoading, setReplayLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ message: string; tone: StatusTone } | null>(
    null,
  );

  // States
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<'online' | 'offline' | 'pending'>(
    'pending',
  );
  const [lastUpdated, setLastUpdated] = useState('');

  const loadData = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const [funnelRes, candidatesRes, dlqRes] = await Promise.all([
        fetch('/api/employer/funnel'),
        fetch(
          `/api/employer/candidates?search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`,
        ),
        fetch('/api/employer/dlq?limit=50'),
      ]);

      if (funnelRes.status === 401 || candidatesRes.status === 401 || dlqRes.status === 401) {
        window.location.assign('/login');
        return;
      }

      if (!funnelRes.ok || !candidatesRes.ok || !dlqRes.ok) {
        throw new Error('Unable to retrieve data from API Gateway');
      }

      setFunnel(await funnelRes.json());
      setCandidates(await candidatesRes.json());
      setDlqItems(await dlqRes.json());
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to synchronize with server');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Socket.IO Real-time Connection
  useEffect(() => {
    let socket: ReturnType<typeof io> | null = null;
    let isMounted = true;

    async function initSocket() {
      try {
        setConnectionStatus('pending');
        const tokenRes = await fetch('/api/employer-token');
        if (!tokenRes.ok) {
          window.location.assign('/login');
          return;
        }
        const { token } = (await tokenRes.json()) as { token: string };
        if (!isMounted || !token) return;

        socket = io(`${gatewayUrl}/events`, {
          transports: ['websocket'],
          auth: { token },
        });

        socket.on('connect', () => {
          if (!isMounted) return;
          setConnectionStatus('online');
        });

        socket.on('disconnect', () => {
          if (!isMounted) return;
          setConnectionStatus('offline');
        });

        socket.on('connect_error', () => {
          if (!isMounted) return;
          setConnectionStatus('offline');
        });

        const handleLiveEvent = (name: string, tone: StatusTone) => (payload: Record<string, unknown>) => {
          if (!isMounted) return;
          const newItem: LiveEventItem = {
            id: `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            name,
            tone,
            payload,
            timestamp: new Date().toLocaleTimeString(),
          };
          setEvents((prev) => [newItem, ...prev].slice(0, 30));
          void loadData();
        };

        socket.on('candidate_submitted', handleLiveEvent('candidate_submitted', 'info'));
        socket.on('evaluation_completed', handleLiveEvent('evaluation_completed', 'success'));
        socket.on('candidate_status_changed', handleLiveEvent('candidate_status_changed', 'warning'));
      } catch {
        if (isMounted) setConnectionStatus('offline');
      }
    }

    void initSocket();

    return () => {
      isMounted = false;
      if (socket) socket.disconnect();
    };
  }, [loadData]);

  const handleLogout = async () => {
    try {
      await fetch('/api/employer-logout', { method: 'POST' });
    } finally {
      window.location.assign('/login');
    }
  };

  const handleConfirmReplay = async () => {
    if (!replayTarget) return;
    setReplayLoading(true);

    try {
      const endpoint =
        replayTarget === 'all'
          ? '/api/employer/dlq/replay/all'
          : `/api/employer/dlq/replay/${replayTarget}`;

      const res = await fetch(endpoint, { method: 'POST' });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message ?? 'Replay request failed');

      setToastMessage({
        message: replayTarget === 'all' ? 'All eligible DLQ jobs queued for replay.' : 'Job queued for replay.',
        tone: 'success',
      });
      await loadData();
    } catch (err) {
      setToastMessage({
        message: err instanceof Error ? err.message : 'Replay operation failed',
        tone: 'danger',
      });
    } finally {
      setReplayLoading(false);
      setReplayTarget(null);
    }
  };

  // Funnel calculations
  const totalCandidates = funnel.applied + funnel.attempted + funnel.evaluated;
  const safeTotal = Math.max(totalCandidates, 1);
  const completionRate = totalCandidates > 0 ? (funnel.evaluated / totalCandidates) * 100 : 0;

  // Candidate filtering & sorting
  const sortedCandidates = useMemo(() => {
    return sortCandidates(candidates, sortKey) as CandidateRow[];
  }, [candidates, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedCandidates.length / pageSize));
  const paginatedCandidates = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedCandidates.slice(start, start + pageSize);
  }, [sortedCandidates, page]);

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col justify-between selection:bg-[var(--color-accent)] selection:text-[var(--color-heading)]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white shadow-sm font-semibold">
              Z
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-[var(--color-heading)]">
                Zetheta Analytics
              </span>
              <span className="hidden sm:inline-block sm:ml-2 pl-2 border-l border-[var(--color-border)] text-xs text-[var(--color-muted)]">
                Recruitment & Evaluation Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <StatusIndicator
              status={connectionStatus}
              label={
                connectionStatus === 'online'
                  ? 'Real-Time Live'
                  : connectionStatus === 'pending'
                    ? 'Connecting'
                    : 'Stream Offline'
              }
            />

            <Button
              variant="secondary"
              size="sm"
              onClick={loadData}
              disabled={refreshing}
              loading={refreshing}
              aria-label="Refresh dashboard data"
            >
              Refresh
            </Button>

            <Button variant="ghost" size="sm" onClick={handleLogout} className="text-xs">
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {/* Page Banner / Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--color-heading)]">
                Candidate Evaluation Overview
              </h1>
              {lastUpdated ? (
                <span className="text-[11px] text-[var(--color-muted)]">
                  (Synced at {lastUpdated})
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Monitor pipeline velocity, review verified assessments, and coordinate distributed worker replays.
            </p>
          </div>

          {/* Tab Selector */}
          <div className="flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] p-1 self-start sm:self-auto">
            <button
              onClick={() => setActiveTab('candidates')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'candidates'
                  ? 'bg-[var(--color-surface)] text-[var(--color-heading)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-heading)]'
              }`}
            >
              Candidates ({candidates.length})
            </button>
            <button
              onClick={() => setActiveTab('activity')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === 'activity'
                  ? 'bg-[var(--color-surface)] text-[var(--color-heading)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-heading)]'
              }`}
            >
              Live Feed
              {events.length > 0 ? (
                <span className="px-1.5 py-0.2 rounded-full bg-[var(--color-accent)] text-[10px] text-[var(--color-heading)] font-bold">
                  {events.length}
                </span>
              ) : null}
            </button>
            <button
              onClick={() => setActiveTab('dlq')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === 'dlq'
                  ? 'bg-[var(--color-surface)] text-[var(--color-heading)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-heading)]'
              }`}
            >
              Dead-Letter Queue
              {dlqItems.length > 0 ? (
                <span className="px-1.5 py-0.2 rounded-full bg-[var(--color-danger)] text-white text-[10px] font-bold">
                  {dlqItems.length}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        {error ? (
          <Alert tone="danger" onDismiss={() => setError('')}>
            {error}
          </Alert>
        ) : null}

        {/* METRICS ROW */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Funnel Statistics">
          <MetricCard
            title="Total Candidates"
            value={totalCandidates}
            subtitle="Registered in platform"
            tone="neutral"
            className="border-[var(--color-border)]"
          />
          <MetricCard
            title="Applied Stage"
            value={funnel.applied}
            subtitle="Profile created"
            percentage={(funnel.applied / safeTotal) * 100}
            tone="info"
            className="border-[var(--color-border)]"
          />
          <MetricCard
            title="Attempted Stage"
            value={funnel.attempted}
            subtitle="Assessment in progress"
            percentage={(funnel.attempted / safeTotal) * 100}
            tone="warning"
            className="border-[var(--color-border)]"
          />
          <MetricCard
            title="Evaluated Stage"
            value={funnel.evaluated}
            subtitle={`${completionRate.toFixed(0)}% completion rate`}
            percentage={completionRate}
            tone="success"
            className="border-[var(--color-border)]"
          />
        </section>

        {/* TAB 1: CANDIDATES MANAGEMENT */}
        {activeTab === 'candidates' && (
          <Card className="p-6 space-y-4 shadow-xs">
            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-4">
              <div className="flex-1 max-w-sm">
                <Input
                  placeholder="Search by candidate name or email..."
                  value={search}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Search candidates"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <div className="w-full sm:w-40">
                  <Select
                    value={statusFilter}
                    onChange={(e: ChangeEvent<HTMLSelectElement>) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter candidates by status"
                  >
                    <option value="">All Statuses</option>
                    <option value="APPLIED">Applied</option>
                    <option value="ATTEMPTED">Attempted</option>
                    <option value="EVALUATED">Evaluated</option>
                  </Select>
                </div>

                <div className="w-full sm:w-56">
                  <Select
                    value={sortKey}
                    onChange={(e: ChangeEvent<HTMLSelectElement>) => setSortKey(e.target.value as SortKey)}
                    aria-label="Sort candidates"
                  >
                    <option value="status">Sort by Status</option>
                    <option value="score">Sort by Score (High to Low)</option>
                    <option value="name">Sort by Name (A-Z)</option>
                  </Select>
                </div>
              </div>
            </div>

            {/* Candidates Table */}
            {loading ? (
              <div className="space-y-3 py-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : paginatedCandidates.length === 0 ? (
              <EmptyState
                title="No candidates found"
                description={
                  search || statusFilter
                    ? 'No candidates match your current search and filter criteria.'
                    : 'No candidates have registered for evaluations yet.'
                }
                action={
                  search || statusFilter ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('');
                      }}
                    >
                      Reset Filters
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div>
                <Table
                  headers={[
                    'Candidate',
                    'Email',
                    'Assessment Status',
                    'Raw Score',
                    'Performance',
                    'Actions',
                  ]}
                >
                  {paginatedCandidates.map((c) => (
                    <tr
                      key={c.candidateId}
                      className="hover:bg-[var(--color-surface-2)]/40 transition-colors cursor-pointer"
                      onClick={() => setSelectedCandidate(c)}
                    >
                      <td className="px-4 py-3.5 first:pl-6 font-semibold text-[var(--color-heading)] flex items-center gap-2.5">
                        <UserAvatar name={c.name} size="sm" />
                        <span>{c.name}</span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--color-muted)]">{c.email}</td>
                      <td className="px-4 py-3.5">
                        <Badge tone={statusBadgeTone(c.status)} size="sm">
                          {c.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">
                        {c.score !== null && c.score !== undefined ? (
                          <span className="font-semibold text-[var(--color-heading)]">{c.score} pts</span>
                        ) : (
                          <span className="text-[var(--color-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 w-36">
                        {c.percentage !== null && c.percentage !== undefined ? (
                          <div className="space-y-1">
                            <span className="text-xs font-semibold text-[var(--color-heading)]">
                              {c.percentage.toFixed(0)}%
                            </span>
                            <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-2)]">
                              <div
                                className="h-full rounded-full bg-[var(--color-primary)]"
                                style={{ width: `${Math.min(100, Math.max(0, c.percentage))}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--color-muted)]">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 last:pr-6">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCandidate(c);
                          }}
                          className="text-xs"
                        >
                          Details →
                        </Button>
                      </td>
                    </tr>
                  ))}
                </Table>

                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  totalItems={sortedCandidates.length}
                  pageSize={pageSize}
                />
              </div>
            )}
          </Card>
        )}

        {/* TAB 2: LIVE FEED */}
        {activeTab === 'activity' && (
          <Card className="p-6 space-y-4 shadow-xs">
            <SectionHeader
              title="Live Real-Time Activity"
              description="Real-time Socket.IO event stream for candidate submissions and transactional evaluation completions."
              actions={
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEvents([])}
                    disabled={events.length === 0}
                    className="text-xs"
                  >
                    Clear Feed
                  </Button>
                </div>
              }
            />

            {events.length === 0 ? (
              <EmptyState
                title="Waiting for real-time events"
                description="Live submissions, evaluation completions, and status changes will appear here automatically."
              />
            ) : (
              <div className="space-y-2.5">
                {events.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)]/40 transition-colors gap-2 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <Badge tone={evt.tone} size="sm">
                        {evt.name.replace(/_/g, ' ')}
                      </Badge>
                      <span className="font-mono text-[11px] text-[var(--color-body)]">
                        {evt.payload.candidateId
                          ? `Candidate: ${String(evt.payload.candidateId).slice(0, 8)}...`
                          : evt.payload.applicationId
                            ? `Application: ${String(evt.payload.applicationId).slice(0, 8)}...`
                            : ''}
                      </span>
                      {evt.payload.score !== undefined ? (
                        <span className="font-semibold text-[var(--color-heading)]">
                          Score: {String(evt.payload.score)} ({String(evt.payload.percentage ?? '')}%)
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-[var(--color-muted)] font-mono self-end sm:self-auto">
                      {evt.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {/* TAB 3: DEAD-LETTER QUEUE (DLQ) MANAGEMENT */}
        {activeTab === 'dlq' && (
          <Card className="p-6 space-y-4 shadow-xs">
            <SectionHeader
              title="Dead-Letter Queue Management"
              description="Terminal job failures that exceeded BullMQ exponential backoff or encountered non-transient errors."
              actions={
                dlqItems.length > 0 ? (
                  <Button
                    variant="accent"
                    size="sm"
                    onClick={() => setReplayTarget('all')}
                    disabled={replayLoading}
                  >
                    Replay All ({dlqItems.length})
                  </Button>
                ) : undefined
              }
            />

            {dlqItems.length === 0 ? (
              <EmptyState
                title="Dead-Letter Queue is Empty"
                description="All evaluation jobs are processing normally. No terminally failed jobs found."
              />
            ) : (
              <Table
                headers={[
                  'Submission ID',
                  'Application ID',
                  'Failure Reason',
                  'Retries',
                  'Next Retry At',
                  'Action',
                ]}
              >
                {dlqItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--color-surface-2)]/40 text-xs">
                    <td className="px-4 py-3 font-mono font-medium text-[var(--color-heading)] first:pl-6 truncate max-w-[140px]">
                      {item.submissionId}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--color-muted)] truncate max-w-[140px]">
                      {item.applicationId}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-danger)] font-medium max-w-[220px] truncate" title={item.failureReason}>
                      {item.failureReason}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <Badge tone="warning" size="sm">
                        {item.retryCount} / 5
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[var(--color-muted)] text-[11px]">
                      {new Date(item.nextRetryAt).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-3 last:pr-6">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setReplayTarget(item.id)}
                        disabled={replayLoading}
                        className="text-xs"
                      >
                        Replay
                      </Button>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        )}
      </main>

      {/* Candidate Details Modal */}
      {selectedCandidate && (
        <Modal
          open={Boolean(selectedCandidate)}
          onClose={() => setSelectedCandidate(null)}
          title="Candidate Details"
          description="Verified candidate record and assessment evaluation results."
          footer={
            <Button variant="secondary" size="sm" onClick={() => setSelectedCandidate(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-3 p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)]">
              <UserAvatar name={selectedCandidate.name} size="md" />
              <div>
                <p className="text-sm font-bold text-[var(--color-heading)]">
                  {selectedCandidate.name}
                </p>
                <p className="text-[var(--color-muted)]">{selectedCandidate.email}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] space-y-1">
                <p className="text-[11px] text-[var(--color-muted)] uppercase tracking-wider">
                  Status
                </p>
                <Badge tone={statusBadgeTone(selectedCandidate.status)}>
                  {selectedCandidate.status}
                </Badge>
              </div>

              <div className="p-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] space-y-1">
                <p className="text-[11px] text-[var(--color-muted)] uppercase tracking-wider">
                  Score
                </p>
                <p className="font-bold text-sm text-[var(--color-heading)]">
                  {selectedCandidate.score !== null && selectedCandidate.score !== undefined
                    ? `${selectedCandidate.score} (${selectedCandidate.percentage?.toFixed(0)}%)`
                    : 'Not Evaluated'}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--color-muted)]">Candidate ID:</span>
                <span className="font-mono text-[var(--color-heading)]">
                  {selectedCandidate.candidateId}
                </span>
              </div>
              {selectedCandidate.applicationId ? (
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted)]">Application ID:</span>
                  <span className="font-mono text-[var(--color-heading)]">
                    {selectedCandidate.applicationId}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </Modal>
      )}

      {/* DLQ Replay Confirmation Dialog */}
      <ConfirmationDialog
        open={Boolean(replayTarget)}
        title={replayTarget === 'all' ? 'Replay All Dead-Letter Jobs?' : 'Replay Failed Job?'}
        message={
          replayTarget === 'all'
            ? `Are you sure you want to re-queue all ${dlqItems.length} failed evaluation jobs back into the BullMQ evaluation cluster?`
            : 'Are you sure you want to re-queue this failed evaluation job back into the processing pipeline?'
        }
        confirmLabel="Confirm Replay"
        cancelLabel="Cancel"
        tone="primary"
        loading={replayLoading}
        onConfirm={handleConfirmReplay}
        onCancel={() => setReplayTarget(null)}
      />

      {/* Feedback Toast */}
      {toastMessage && (
        <Toast
          message={toastMessage.message}
          tone={toastMessage.tone}
          onClose={() => setToastMessage(null)}
        />
      )}

      {/* Footer */}
      <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] py-4 px-4 text-center text-xs text-[var(--color-muted)]">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <span>&copy; {new Date().getFullYear()} Zetheta Recruitment Analytics</span>
          <span className="text-[11px]">Real-Time Distributed Pipeline</span>
        </div>
      </footer>
    </div>
  );
}
