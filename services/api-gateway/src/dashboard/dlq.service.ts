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
    const items = await this.list(limit);
    for (const item of items) {
      await prisma.failedEvaluationJob.update({
        where: { id: item.id },
        data: { nextRetryAt: new Date(), retryCount: 0 },
      });
      replayCounter.inc();
    }
    return { replayed: items.length };
  }

  async onModuleDestroy() {
    await prisma.$disconnect();
  }
}
