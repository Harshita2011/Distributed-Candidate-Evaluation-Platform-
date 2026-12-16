import { PrismaClient } from '@prisma/client';
import { Queue, Worker, QueueEvents, Job } from 'bullmq';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import { computeScore } from './scoring';
import { Counter, Gauge, Histogram } from 'prom-client';
import { workerEnv } from '../env';
import { buildReplayJobId, computeNextRetryAt } from './retry';
import { isTransientError, shouldReplayFailedJob } from './resilience';

const prisma = new PrismaClient();
const connection = new Redis(workerEnv.redisUrl, {
  maxRetriesPerRequest: null,
});
const workerSuccessCounter = new Counter({
  name: 'evaluation_worker_success_total',
  help: 'Total successful evaluation jobs',
});
const workerFailureCounter = new Counter({
  name: 'evaluation_worker_failure_total',
  help: 'Total failed evaluation jobs',
});
const workerDuration = new Histogram({
  name: 'evaluation_worker_duration_seconds',
  help: 'Duration of evaluation job processing in seconds',
  buckets: [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});
const submissionToScoreDuration = new Histogram({
  name: 'submission_to_score_duration_seconds',
  help: 'Duration from submission request to evaluation completion in seconds',
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60],
});
const replayCounter = new Counter({
  name: 'evaluation_replay_total',
  help: 'Total DLQ replay attempts',
});
const replaySuccessCounter = new Counter({
  name: 'evaluation_replay_success_total',
  help: 'Total successful DLQ replays',
});
const queueLagGauge = new Gauge({
  name: 'evaluation_queue_lag_jobs',
  help: 'Queued jobs waiting to be processed',
});
const successRateGauge = new Gauge({
  name: 'evaluation_success_rate',
  help: 'Worker success ratio between 0 and 1',
});
const cleanupCounter = new Counter({
  name: 'evaluation_cleanup_runs_total',
  help: 'Total cleanup scheduler runs',
});

interface EvaluationJob {
  submissionId: string;
  applicationId: string;
  candidateId: string;
  idempotencyKey: string;
  attempt: number;
  requestedAt: string;
}

type EvaluationJobName = 'evaluation.requested' | 'evaluation.failed';

export class WorkerApp {
  private readonly queueName = 'evaluation-queue';
  private readonly queue = new Queue<EvaluationJob, unknown, EvaluationJobName>(this.queueName, { connection });
  private readonly queueEvents = new QueueEvents(this.queueName, { connection });
  private readonly deadLetterQueue = new Queue<EvaluationJob, unknown, EvaluationJobName>('evaluation-dead-letter-queue', {
    connection,
  });
  private worker?: Worker<EvaluationJob, unknown, EvaluationJobName>;
  private replayInterval?: NodeJS.Timeout;
  private cleanupInterval?: NodeJS.Timeout;
  private metricsInterval?: NodeJS.Timeout;
  private isShuttingDown = false;

  async start() {
    this.queueEvents.on('failed', ({ jobId, failedReason }) => {
      console.error('Job failed', { jobId, failedReason });
    });

    this.worker = new Worker<EvaluationJob, unknown, EvaluationJobName>(
      this.queueName,
      async (job) => this.process(job),
      {
        connection,
        concurrency: workerEnv.concurrency,
      },
    );

    this.worker.on('failed', async (job, error) => {
      if (!job) return;
      const maxAttempts = job.opts.attempts ?? 5;
      const isExhausted = job.attemptsMade >= maxAttempts;
      const isTerminal = !isTransientError(error.message) || isExhausted;

      workerFailureCounter.inc();
      await this.updateSuccessRate();

      // Only route to the terminal dead-letter queue if attempts are exhausted or the error is permanent
      if (isTerminal) {
        await this.recordFailure(job, error.message);
      }
    });

    console.log('evaluation-worker started');
    this.scheduleFallbackReplay();
    this.scheduleCleanupJobs();
    this.scheduleQueueMetrics();
  }

  async stop() {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;
    if (this.replayInterval) clearInterval(this.replayInterval);
    if (this.cleanupInterval) clearInterval(this.cleanupInterval);
    if (this.metricsInterval) clearInterval(this.metricsInterval);
    await this.worker?.close();
    await this.queueEvents.close();
    await this.queue.close();
    await this.deadLetterQueue.close();
    connection.disconnect();
    await prisma.$disconnect();
  }

  private async process(job: Job<EvaluationJob, unknown, EvaluationJobName>) {
    const endTimer = workerDuration.startTimer();
    const { applicationId, candidateId, submissionId } = job.data;

    let score = await prisma.score.findUnique({ where: { applicationId } });

    if (score) {
      // Reconcile status if crash happened after score insertion but before status was finalized
      const app = await prisma.application.findUnique({ where: { id: applicationId } });
      if (app && app.status !== 'EVALUATED') {
        await prisma.$transaction([
          prisma.application.update({
            where: { id: applicationId },
            data: { status: 'EVALUATED', completedAt: app.completedAt ?? new Date() },
          }),
          prisma.candidate.update({
            where: { id: candidateId },
            data: { status: 'EVALUATED' },
          }),
        ]);
      }
    } else {
      // Validate application ownership and existence
      const application = await prisma.application.findUnique({
        where: { id: applicationId },
      });

      if (!application) {
        throw new Error(`Application not found: ${applicationId}`);
      }
      if (application.candidateId !== candidateId) {
        throw new Error(`Candidate mismatch for application: ${applicationId}`);
      }

      const responses = await prisma.response.findMany({
        where: { applicationId, submissionId },
        include: { question: true },
      });

      if (!responses.length) {
        throw new Error('No responses found for submission');
      }

      const computed = computeScore(
        responses.map((response) => ({
          selectedAnswer: response.selectedAnswer,
          correctAnswer: response.question.correctAnswer,
        })),
      );

      // Critical database writes are performed atomically inside a Prisma transaction
      try {
        score = await prisma.$transaction(async (tx) => {
          const createdScore = await tx.score.create({
            data: {
              id: randomUUID(),
              applicationId,
              score: computed.score,
              percentage: computed.percentage,
              workerVersion: 'v1',
            },
          });

          await tx.application.update({
            where: { id: applicationId },
            data: { status: 'EVALUATED', completedAt: new Date() },
          });

          await tx.candidate.update({
            where: { id: candidateId },
            data: { status: 'EVALUATED' },
          });

          return createdScore;
        });
      } catch (err) {
        // Handle race conditions where another concurrent worker completed the transaction first
        if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
          score = await prisma.score.findUnique({ where: { applicationId } });
          if (!score) throw err;
        } else {
          throw err;
        }
      }
    }

    if (!score) {
      throw new Error(`Unable to resolve score record for application ${applicationId}`);
    }

    // Network publications are executed reliably outside the DB transaction
    await this.publishEventOnce(`evaluation_completed:${applicationId}`, 'evaluation_completed', {
      type: 'evaluation_completed',
      applicationId,
      candidateId,
      score: score.score,
      percentage: score.percentage,
      evaluatedAt: score.evaluatedAt,
    });

    await this.publishEventOnce(`candidate_status_changed:${applicationId}:EVALUATED`, 'candidate_status_changed', {
      type: 'candidate_status_changed',
      applicationId,
      candidateId,
      status: 'EVALUATED',
      changedAt: new Date().toISOString(),
    });

    workerSuccessCounter.inc();
    const submissionLatency = Math.max(0, Date.now() - Date.parse(job.data.requestedAt));
    submissionToScoreDuration.observe(submissionLatency / 1000);
    await this.updateSuccessRate();
    endTimer();
    return score;
  }

  private async recordFailure(job: Job<EvaluationJob, unknown, EvaluationJobName>, failureReason: string) {
    const { submissionId, applicationId, candidateId } = job.data;
    await prisma.failedEvaluationJob.upsert({
      where: {
        submissionId_applicationId: {
          submissionId,
          applicationId,
        },
      },
      update: {
        failureReason,
        retryCount: job.attemptsMade,
        nextRetryAt: computeNextRetryAt(),
      },
      create: {
        submissionId,
        applicationId,
        candidateId,
        payload: JSON.parse(JSON.stringify(job.data)),
        failureReason,
        retryCount: job.attemptsMade,
        nextRetryAt: computeNextRetryAt(),
      },
    });
    await this.deadLetterQueue.add('evaluation.failed', job.data, {
      removeOnComplete: false,
      removeOnFail: false,
      jobId: `${submissionId}-dlq-${job.attemptsMade}`,
    });
  }

  private scheduleFallbackReplay() {
    this.replayInterval = setInterval(async () => {
      if (this.isShuttingDown) return;
      const now = new Date();
      const leaseUntil = new Date(Date.now() + 5 * 60 * 1000); // 5-minute lease lock

      // Query candidate failed records that are ready for retry and haven't exceeded maximum attempts
      const pending = await prisma.failedEvaluationJob.findMany({
        where: {
          nextRetryAt: { lte: now },
          retryCount: { lt: 5 },
        },
        take: 20,
        orderBy: { createdAt: 'asc' },
      });

      for (const item of pending) {
        if (!shouldReplayFailedJob(item.retryCount, 5)) {
          continue;
        }

        // Atomically claim the record to prevent concurrent workers from replaying simultaneously
        const claim = await prisma.failedEvaluationJob.updateMany({
          where: {
            id: item.id,
            nextRetryAt: { lte: now },
          },
          data: {
            nextRetryAt: leaseUntil,
            retryCount: { increment: 1 },
          },
        });

        if (claim.count === 0) {
          // Record claimed by another worker instance
          continue;
        }

        try {
          replayCounter.inc();
          const jobPayload = item.payload as unknown as EvaluationJob;
          jobPayload.attempt = item.retryCount + 1;

          await this.queue.add('evaluation.requested', jobPayload, {
            attempts: 5,
            backoff: {
              type: 'exponential',
              delay: 1000,
            },
            jobId: buildReplayJobId(item.submissionId, item.retryCount),
          });

          await prisma.failedEvaluationJob.delete({ where: { id: item.id } });
          replaySuccessCounter.inc();
        } catch (error) {
          await prisma.failedEvaluationJob.update({
            where: { id: item.id },
            data: {
              nextRetryAt: computeNextRetryAt(Date.now(), 60_000),
              failureReason: error instanceof Error ? error.message : 'Replay enqueue failed',
            },
          });
        }
      }
    }, 30_000);
  }

  private scheduleCleanupJobs() {
    this.cleanupInterval = setInterval(async () => {
      if (this.isShuttingDown) return;
      cleanupCounter.inc();
      const now = new Date();
      await prisma.usedNonce.deleteMany({ where: { expiresAt: { lte: now } } });
      await prisma.failedEvaluationJob.deleteMany({
        where: { createdAt: { lte: new Date(Date.now() - workerEnv.failedJobRetentionMs) } },
      });
      await this.deleteKeysWithoutExpiry('event:*');
      await this.deleteKeysWithoutExpiry('submission-lock:*');
    }, workerEnv.cleanupIntervalMs);
  }

  private scheduleQueueMetrics() {
    this.metricsInterval = setInterval(async () => {
      if (this.isShuttingDown) return;
      const waiting = await this.queue.getWaitingCount();
      queueLagGauge.set(waiting);
    }, 5_000);
  }

  private async updateSuccessRate() {
    const [success, failure] = await Promise.all([
      workerSuccessCounter.get(),
      workerFailureCounter.get(),
    ]);
    const successValue = success.values[0]?.value ?? 0;
    const failureValue = failure.values[0]?.value ?? 0;
    const total = successValue + failureValue;
    successRateGauge.set(total > 0 ? successValue / total : 1);
  }

  private async deleteKeysWithoutExpiry(pattern: string) {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await connection.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys && keys.length > 0) {
        for (const key of keys) {
          const ttl = await connection.ttl(key);
          if (ttl === -1) {
            await connection.del(key);
          }
        }
      }
    } while (cursor !== '0');
  }

  private async publishEventOnce(idempotencyKey: string, event: string, payload: Record<string, unknown>) {
    const published = await connection.set(`event:${idempotencyKey}`, '1', 'EX', 3600, 'NX');
    if (!published) return;
    await connection.publish(
      'dashboard-events',
      JSON.stringify({
        event,
        payload,
      }),
    );
  }
}
