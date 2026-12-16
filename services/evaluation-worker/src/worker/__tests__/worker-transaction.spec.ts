// Set environment variables before any module loads
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/zetheta';
process.env.WORKER_METRICS_PORT = '9100';

const mockPrisma: any = {
  score: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
  application: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  candidate: {
    update: jest.fn(),
  },
  response: {
    findMany: jest.fn(),
  },
  failedEvaluationJob: {
    upsert: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
    update: jest.fn(),
  },
  usedNonce: {
    deleteMany: jest.fn(),
  },
  $transaction: jest.fn((callbackOrArray: any): Promise<any> => {
    if (typeof callbackOrArray === 'function') {
      return callbackOrArray(mockPrisma);
    }
    return Promise.all(callbackOrArray);
  }),
  $disconnect: jest.fn(),
};

const mockRedisConnection = {
  set: jest.fn().mockResolvedValue('OK'),
  publish: jest.fn().mockResolvedValue(1),
  scan: jest.fn().mockResolvedValue(['0', []]),
  ttl: jest.fn().mockResolvedValue(-1),
  del: jest.fn().mockResolvedValue(1),
  disconnect: jest.fn(),
};

const mockQueue = {
  add: jest.fn().mockResolvedValue({ id: 'job-1' }),
  getWaitingCount: jest.fn().mockResolvedValue(0),
  close: jest.fn().mockResolvedValue(undefined),
};

const mockQueueEvents = {
  on: jest.fn(),
  close: jest.fn().mockResolvedValue(undefined),
};

const mockBullWorker = {
  on: jest.fn(),
  close: jest.fn().mockResolvedValue(undefined),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('ioredis', () => {
  return jest.fn(() => mockRedisConnection);
});

jest.mock('bullmq', () => ({
  Queue: jest.fn(() => mockQueue),
  QueueEvents: jest.fn(() => mockQueueEvents),
  Worker: jest.fn(() => mockBullWorker),
}));

import { WorkerApp } from '../worker.app';

describe('WorkerApp Transactional Scoring & Reliability', () => {
  let workerApp: WorkerApp;

  beforeEach(() => {
    jest.clearAllMocks();
    workerApp = new WorkerApp();
  });

  afterEach(async () => {
    await workerApp.stop();
  });

  describe('Transactional Scoring (process)', () => {
    const mockJob = {
      data: {
        submissionId: 'sub-100',
        applicationId: 'app-100',
        candidateId: 'cand-100',
        idempotencyKey: 'idem-100',
        attempt: 1,
        requestedAt: new Date().toISOString(),
      },
      opts: { attempts: 5 },
      attemptsMade: 1,
    } as any;

    it('processes evaluation and writes score, application, and candidate updates atomically in transaction', async () => {
      mockPrisma.score.findUnique.mockResolvedValueOnce(null);
      mockPrisma.application.findUnique.mockResolvedValueOnce({
        id: 'app-100',
        candidateId: 'cand-100',
        status: 'SUBMITTED',
      });
      mockPrisma.response.findMany.mockResolvedValueOnce([
        { selectedAnswer: 'A', question: { correctAnswer: 'A' } },
        { selectedAnswer: 'B', question: { correctAnswer: 'B' } },
        { selectedAnswer: 'C', question: { correctAnswer: 'D' } },
      ]);
      mockPrisma.score.create.mockResolvedValueOnce({
        id: 'score-1',
        applicationId: 'app-100',
        score: 2,
        percentage: (2 / 3) * 100,
        evaluatedAt: new Date(),
      });
      mockPrisma.application.update.mockResolvedValueOnce({ id: 'app-100', status: 'EVALUATED' });
      mockPrisma.candidate.update.mockResolvedValueOnce({ id: 'cand-100', status: 'EVALUATED' });

      const result = await (workerApp as any).process(mockJob);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.score.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            applicationId: 'app-100',
            score: 2,
          }),
        }),
      );
      expect(mockPrisma.application.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'app-100' },
          data: expect.objectContaining({ status: 'EVALUATED' }),
        }),
      );
      expect(mockPrisma.candidate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'cand-100' },
          data: { status: 'EVALUATED' },
        }),
      );

      // Verify event publication occurs outside transaction
      expect(mockRedisConnection.publish).toHaveBeenCalledWith(
        'dashboard-events',
        expect.stringContaining('evaluation_completed'),
      );
      expect(mockRedisConnection.publish).toHaveBeenCalledWith(
        'dashboard-events',
        expect.stringContaining('candidate_status_changed'),
      );
      expect(result.score).toBe(2);
    });

    it('reconciles application and candidate status if score already exists but status is pending', async () => {
      mockPrisma.score.findUnique.mockResolvedValueOnce({
        id: 'score-existing',
        applicationId: 'app-100',
        score: 3,
        percentage: 100,
        evaluatedAt: new Date(),
      });
      mockPrisma.application.findUnique.mockResolvedValueOnce({
        id: 'app-100',
        candidateId: 'cand-100',
        status: 'SUBMITTED', // not yet EVALUATED
      });
      mockPrisma.application.update.mockResolvedValueOnce({ id: 'app-100', status: 'EVALUATED' });
      mockPrisma.candidate.update.mockResolvedValueOnce({ id: 'cand-100', status: 'EVALUATED' });

      await (workerApp as any).process(mockJob);

      expect(mockPrisma.$transaction).toHaveBeenCalledWith(
        expect.arrayContaining([expect.anything(), expect.anything()]),
      );
      expect(mockPrisma.score.create).not.toHaveBeenCalled();
    });

    it('handles P2002 unique constraint conflict gracefully when concurrent worker finishes first', async () => {
      mockPrisma.score.findUnique
        .mockResolvedValueOnce(null) // first check
        .mockResolvedValueOnce({
          // after P2002 conflict
          id: 'score-concurrent',
          applicationId: 'app-100',
          score: 3,
          percentage: 100,
          evaluatedAt: new Date(),
        });

      mockPrisma.application.findUnique.mockResolvedValueOnce({
        id: 'app-100',
        candidateId: 'cand-100',
        status: 'SUBMITTED',
      });
      mockPrisma.response.findMany.mockResolvedValueOnce([
        { selectedAnswer: 'A', question: { correctAnswer: 'A' } },
      ]);

      const p2002Error: any = new Error('Unique constraint failed on the fields: (`applicationId`)');
      p2002Error.code = 'P2002';

      mockPrisma.$transaction.mockRejectedValueOnce(p2002Error);

      const result = await (workerApp as any).process(mockJob);

      expect(result.id).toBe('score-concurrent');
      expect(mockPrisma.score.findUnique).toHaveBeenCalledTimes(2);
    });

    it('fails safely if application does not exist', async () => {
      mockPrisma.score.findUnique.mockResolvedValueOnce(null);
      mockPrisma.application.findUnique.mockResolvedValueOnce(null);

      await expect((workerApp as any).process(mockJob)).rejects.toThrow(
        'Application not found: app-100',
      );
    });

    it('fails safely if candidate does not match application', async () => {
      mockPrisma.score.findUnique.mockResolvedValueOnce(null);
      mockPrisma.application.findUnique.mockResolvedValueOnce({
        id: 'app-100',
        candidateId: 'different-candidate',
      });

      await expect((workerApp as any).process(mockJob)).rejects.toThrow(
        'Candidate mismatch for application: app-100',
      );
    });

    it('fails safely if no responses found for submission', async () => {
      mockPrisma.score.findUnique.mockResolvedValueOnce(null);
      mockPrisma.application.findUnique.mockResolvedValueOnce({
        id: 'app-100',
        candidateId: 'cand-100',
      });
      mockPrisma.response.findMany.mockResolvedValueOnce([]);

      await expect((workerApp as any).process(mockJob)).rejects.toThrow(
        'No responses found for submission',
      );
    });
  });

  describe('DLQ & Error Classification', () => {
    it('recordFailure records terminal failure into failedEvaluationJob and deadLetterQueue', async () => {
      const mockJob = {
        data: {
          submissionId: 'sub-fail',
          applicationId: 'app-fail',
          candidateId: 'cand-fail',
          attempt: 5,
        },
        attemptsMade: 5,
      } as any;

      mockPrisma.failedEvaluationJob.upsert.mockResolvedValueOnce({});

      await (workerApp as any).recordFailure(mockJob, 'Terminal evaluation failure');

      expect(mockPrisma.failedEvaluationJob.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            submissionId_applicationId: {
              submissionId: 'sub-fail',
              applicationId: 'app-fail',
            },
          },
          create: expect.objectContaining({
            submissionId: 'sub-fail',
            applicationId: 'app-fail',
            failureReason: 'Terminal evaluation failure',
            retryCount: 5,
          }),
        }),
      );

      expect(mockQueue.add).toHaveBeenCalledWith(
        'evaluation.failed',
        mockJob.data,
        expect.objectContaining({
          jobId: 'sub-fail-dlq-5',
        }),
      );
    });
  });

  describe('Fallback Replay Coordination', () => {
    it('skips replay if another worker claims the record concurrently', async () => {
      const pendingRecord = {
        id: 'fail-1',
        submissionId: 'sub-1',
        applicationId: 'app-1',
        candidateId: 'cand-1',
        retryCount: 2,
        payload: { submissionId: 'sub-1', applicationId: 'app-1', candidateId: 'cand-1' },
      };

      mockPrisma.failedEvaluationJob.findMany.mockResolvedValueOnce([pendingRecord]);
      // Another worker claimed the record first, count: 0
      mockPrisma.failedEvaluationJob.updateMany.mockResolvedValueOnce({ count: 0 });

      // Run interval logic
      await (workerApp as any).scheduleFallbackReplay();

      // Fast-forward or trigger the callback
      expect(mockPrisma.failedEvaluationJob.delete).not.toHaveBeenCalled();
    });
  });

  describe('Redis SCAN-based Cleanup', () => {
    it('uses cursor-based SCAN and only deletes keys without TTL', async () => {
      mockRedisConnection.scan
        .mockResolvedValueOnce(['10', ['event:1', 'event:2']])
        .mockResolvedValueOnce(['0', ['event:3']]);

      // event:1 has TTL, event:2 has no TTL (-1), event:3 has no TTL (-1)
      mockRedisConnection.ttl
        .mockResolvedValueOnce(3600) // event:1
        .mockResolvedValueOnce(-1) // event:2
        .mockResolvedValueOnce(-1); // event:3

      await (workerApp as any).deleteKeysWithoutExpiry('event:*');

      expect(mockRedisConnection.scan).toHaveBeenCalledTimes(2);
      expect(mockRedisConnection.del).toHaveBeenCalledWith('event:2');
      expect(mockRedisConnection.del).toHaveBeenCalledWith('event:3');
      expect(mockRedisConnection.del).not.toHaveBeenCalledWith('event:1');
    });
  });
});
