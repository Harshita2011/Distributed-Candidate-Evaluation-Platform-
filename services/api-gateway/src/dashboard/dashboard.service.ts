import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

@Injectable()
export class DashboardService implements OnModuleDestroy {
  async getFunnel() {
    const [applied, attempted, evaluated] = await Promise.all([
      prisma.candidate.count({ where: { status: 'APPLIED' } }),
      prisma.candidate.count({ where: { status: 'ATTEMPTED' } }),
      prisma.candidate.count({ where: { status: 'EVALUATED' } }),
    ]);

    return { applied, attempted, evaluated };
  }

  async getCandidates({
    search,
    status,
  }: {
    search?: string;
    status?: 'APPLIED' | 'ATTEMPTED' | 'EVALUATED';
  }) {
    const candidates = await prisma.candidate.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { email: { contains: search, mode: 'insensitive' } },
                { name: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        applications: {
          orderBy: { createdAt: 'desc' },
          include: { score: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return candidates.map((candidate) => {
      const latest = candidate.applications[0];
      return {
        candidateId: candidate.id,
        email: candidate.email,
        name: candidate.name,
        status: candidate.status,
        applicationId: latest?.id,
        applicationStatus: latest?.status,
        score: latest?.score?.score ?? null,
        percentage: latest?.score?.percentage ?? null,
        evaluatedAt: latest?.score?.evaluatedAt ?? null,
      };
    });
  }

  async getScore(applicationId: string) {
    const score = await prisma.score.findUnique({ where: { applicationId } });
    if (!score) {
      return { found: false };
    }
    return {
      found: true,
      applicationId,
      score: score.score,
      percentage: score.percentage,
      evaluatedAt: score.evaluatedAt,
    };
  }

  async onModuleDestroy() {
    await prisma.$disconnect();
  }
}
