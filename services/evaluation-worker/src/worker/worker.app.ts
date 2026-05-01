import { PrismaClient } from '@prisma/client';
import { Queue, Worker, QueueEvents, Job } from 'bullmq';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import { computeScore } from './scoring';
import { Counter, Gauge, Histogram } from 'prom-client';
import { workerEnv } from '../env';
import { buildReplayJobId, computeNextRetryAt } from './retry';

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

export class WorkerApp {
  private readonly queueName = 'evaluation-queue';
  private readonly queue = new Queue<EvaluationJob>(this.queueName, { connection });
  private readonly queueEvents = new QueueEvents(this.queueName, { connection });
  private readonly deadLetterQueue = new Queue<EvaluationJob>('evaluation-dead-letter-queue', { connection });
  private worker?: Worker<EvaluationJob>;
  private replayInterval?: NodeJS.Timeout;
  private cleanupInterval?: NodeJS.Timeout;
  private metricsInterval?: NodeJS.Timeout;
  private isShuttingDown = false;

  async start() {
    this.queueEvents.on('failed', ({ jobId, failedReason }) => {
      console.error('Job failed', { jobId, failedReason });
    });

    this.worker = new Worker<EvaluationJob>(
      this.queueName,
      async (job) => this.process(job),
      {
        connection,
        concurrency: workerEnv.concurrency,
      },
    );

    this.worker.on('failed', async (job, error) => {
      if (!job) return;
      await this.recordFailure(job, error.message);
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

  private async process(job: Job<EvaluationJob>) {
    const endTimer = workerDuration.startTimer();
    const { applicationId, candidateId, submissionId } = job.data;

    const existingScore = await prisma.score.findUnique({ where: { applicationId } });
    if (existingScore) {
      return existingScore;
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

    const score = await prisma.score.create({
      data: {
        id: randomUUID(),
        applicationId,
        score: computed.score,
        percentage: computed.percentage,
        workerVersion: 'v1',
      },
    });

    await prisma.application.update({
      where: { id: applicationId },
      data: { status: 'EVALUATED', completedAt: new Date() },
    });

    await prisma.candidate.update({
      where: { id: candidateId },
      data: { status: 'EVALUATED' },
    });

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

  private async recordFailure(job: Job<EvaluationJob>, failureReason: string) {
    workerFailureCounter.inc();
    await this.updateSuccessRate();
    const { submissionId, applicationId, candidateId } = job.data;
    await prisma.failedEvaluationJob.create({
      data: {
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
      jobId: `${submissionId}:${job.attemptsMade}`,
    });
  }

  private scheduleFallbackReplay() {
    this.replayInterval = setInterval(async () => {
      if (this.isShuttingDown) return;
      const pending = await prisma.failedEvaluationJob.findMany({
        where: { nextRetryAt: { lte: new Date() } },
        take: 20,
        orderBy: { createdAt: 'asc' },
      });

      for (const item of pending) {
        try {
          replayCounter.inc();
          await this.queue.add('evaluation.requested', item.payload as unknown as EvaluationJob, {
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
              retryCount: { increment: 1 },
              nextRetryAt: computeNextRetryAt(),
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
    const keys = await connection.keys(pattern);
    for (const key of keys) {
      const ttl = await connection.ttl(key);
      if (ttl === -1) {
        await connection.del(key);
      }
    }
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
