import Redis from 'ioredis';
import { Queue } from 'bullmq';
import { getAssessmentEnv } from './env';

let connection: Redis | null = null;
let queue: Queue | null = null;

const getConnection = (): Redis => {
  if (!connection) {
    const assessmentEnv = getAssessmentEnv();
    connection = new Redis(assessmentEnv.redisUrl, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });
  }
  return connection;
};

export const getEvaluationQueue = (): Queue => {
  if (!queue) {
    queue = new Queue('evaluation-queue', { connection: getConnection() });
  }
  return queue;
};

export const getRedisPublisher = (): Redis => getConnection();
