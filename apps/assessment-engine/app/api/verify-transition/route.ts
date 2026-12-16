import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAssessmentEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const assessmentEnv = getAssessmentEnv();
    const body = (await request.json()) as { token?: string };
    if (!body.token) {
      return NextResponse.json({ message: 'Token is required' }, { status: 400 });
    }

    const verifyResponse = await fetch(`${assessmentEnv.authServiceUrl}/auth/verify-transition-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: body.token }),
      cache: 'no-store',
    });

    const verifyData = await verifyResponse.json();
    if (!verifyResponse.ok) {
      return NextResponse.json(verifyData, { status: verifyResponse.status });
    }

    let application = await prisma.application.findFirst({
      where: {
        candidateId: verifyData.candidateId,
        status: { in: ['CREATED', 'STARTED'] },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!application) {
      application = await prisma.application.create({
        data: {
          candidateId: verifyData.candidateId,
          status: 'CREATED',
        },
      });
    }

    await prisma.$transaction([
      prisma.application.update({
        where: { id: application.id },
        data: {
          sessionTokenId: verifyData.sessionId,
          status: 'STARTED',
          startedAt: new Date(),
        },
      }),
      prisma.candidate.update({
        where: { id: verifyData.candidateId },
        data: { status: 'ATTEMPTED' },
      }),
    ]);

    return NextResponse.json({
      valid: true,
      candidateId: verifyData.candidateId,
      applicationId: application.id,
      sessionId: verifyData.sessionId,
    });
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Verification failed' },
      { status: 500 },
    );
  }
}
