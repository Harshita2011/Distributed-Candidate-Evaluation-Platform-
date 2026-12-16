import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Counter } from 'prom-client';

const prisma = new PrismaClient();
const replayCounter = new Counter({
  name: 'gateway_dlq_replay_total',
  help: 'Total replay requests from dashboard',
});

@Injectable()
export class DlqService implements OnModuleDestroy {
  async list(limit = 50) {
    return prisma.failedEvaluationJob.findMany({
      orderBy: { createdAt: 'asc' },
      take: Math.min(limit, 200),
    });
  }

  async replayOne(id: string) {
    const item = await prisma.failedEvaluationJob.findUnique({ where: { id } });
    if (!item) {
      return { replayed: false, reason: 'Not found' };
    }
    await prisma.failedEvaluationJob.update({
      where: { id },
      data: { nextRetryAt: new Date(), retryCount: 0 },
    });
    replayCounter.inc();
    return { replayed: true };
  }

  async replayAll(limit = 50) {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const items = await prisma.failedEvaluationJob.findMany({
      orderBy: { createdAt: 'asc' },
      take: safeLimit,
      select: { id: true },
    });
    if (!items.length) {
      return { replayed: 0 };
    }
    const ids = items.map((i) => i.id);
    const updated = await prisma.failedEvaluationJob.updateMany({
      where: { id: { in: ids } },
      data: { nextRetryAt: new Date(), retryCount: 0 },
    });
    replayCounter.inc(updated.count);
    return { replayed: updated.count };
  }

  async onModuleDestroy() {
    await prisma.$disconnect();
  }
}
