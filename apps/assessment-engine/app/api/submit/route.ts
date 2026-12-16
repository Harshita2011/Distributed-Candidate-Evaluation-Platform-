import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getEvaluationQueue, getRedisPublisher } from '@/lib/queue';
import { validateSubmissionPayload } from '@/lib/submission-payload';
export const dynamic = 'force-dynamic';

const publishEventOnce = async (idempotencyKey: string, event: string, payload: Record<string, unknown>) => {
  const publisher = getRedisPublisher();
  const published = await publisher.set(`event:${idempotencyKey}`, '1', 'EX', 3600, 'NX');
  if (!published) return;
  await publisher.publish('dashboard-events', JSON.stringify({ event, payload }));
};

export async function POST(request: NextRequest) {
  let lockKey: string | null = null;
  let rateLimitKey: string | null = null;
  try {
    const body = (await request.json()) as {
      applicationId?: string;
      candidateId?: string;
      answers?: Array<{ questionId: string; selectedAnswer: string }>;
    };

    const expectedQuestionsCount = await prisma.question.count();
    const payloadCheck = validateSubmissionPayload({
      ...body,
      expectedQuestionsCount,
    });
    if (!payloadCheck.valid) {
      return NextResponse.json({ message: payloadCheck.message }, { status: 400 });
    }
    const applicationId = body.applicationId!;
    const candidateId = body.candidateId!;
    const answers = body.answers!;

    rateLimitKey = `candidate-submit-rate:${candidateId}`;
    const rateValue = await getRedisPublisher().incr(rateLimitKey);
    if (rateValue === 1) {
      await getRedisPublisher().expire(rateLimitKey, 60);
    }
    if (rateValue > 6) {
      return NextResponse.json({ message: 'Submission rate limit exceeded' }, { status: 429 });
    }

    const uniqueQuestionIds = new Set(answers.map((answer) => answer.questionId));

    const submissionId = randomUUID();
    lockKey = `submission-lock:${applicationId}`;
    const lockAcquired = await getRedisPublisher().set(lockKey, submissionId, 'EX', 30, 'NX');
    if (!lockAcquired) {
      return NextResponse.json({ message: 'Submission in progress or already completed' }, { status: 409 });
    }

    try {
      await prisma.$transaction(async (tx) => {
        const questionCount = await tx.question.count({
          where: {
            id: {
              in: [...uniqueQuestionIds],
            },
          },
        });
        if (questionCount !== expectedQuestionsCount) {
          throw new Error('INVALID_QUESTION_SET');
        }

        const statusUpdate = await tx.application.updateMany({
          where: { id: applicationId, candidateId, status: 'STARTED' },
          data: { status: 'SUBMITTED', completedAt: new Date() },
        });
        if (statusUpdate.count !== 1) {
          throw new Error('DUPLICATE_OR_INVALID_STATE');
        }

        await tx.response.createMany({
          data: answers.map((item) => ({
            id: randomUUID(),
            applicationId,
            questionId: item.questionId,
            selectedAnswer: item.selectedAnswer,
            submissionId,
            submittedAt: new Date(),
          })),
        });

        await tx.candidate.update({
          where: { id: candidateId },
          data: { status: 'ATTEMPTED' },
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'DUPLICATE_OR_INVALID_STATE') {
        return NextResponse.json({ message: 'Duplicate submission blocked' }, { status: 409 });
      }
      if (error instanceof Error && error.message === 'INVALID_QUESTION_SET') {
        return NextResponse.json({ message: 'Question set does not match assessment' }, { status: 400 });
      }
      throw error;
    }

    const jobPayload = {
      type: 'evaluation.requested' as const,
      submissionId,
      applicationId,
      candidateId,
      idempotencyKey: `${applicationId}:${submissionId}`,
      attempt: 0,
      requestedAt: new Date().toISOString(),
    };

    let queued = false;
    try {
      await getEvaluationQueue().add('evaluation.requested', jobPayload, {
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: 100,
        removeOnFail: 1000,
        jobId: `${applicationId}-${submissionId}`,
      });
      queued = true;
    } catch (error) {
      await prisma.failedEvaluationJob.create({
        data: {
          submissionId,
          applicationId,
          candidateId,
          payload: jobPayload,
          failureReason: error instanceof Error ? error.message : 'Redis queue unavailable',
          retryCount: 0,
          nextRetryAt: new Date(Date.now() + 60_000),
        },
      });
    }

    await publishEventOnce(`candidate_submitted:${submissionId}`, 'candidate_submitted', {
      type: 'candidate_submitted',
      applicationId,
      candidateId,
      submittedAt: new Date().toISOString(),
      submissionId,
    });

    await publishEventOnce(`candidate_status_changed:${applicationId}:ATTEMPTED`, 'candidate_status_changed', {
      type: 'candidate_status_changed',
      applicationId,
      candidateId,
      status: 'ATTEMPTED',
      changedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      submissionId,
      queued,
    });
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Submission failed' },
      { status: 500 },
    );
  } finally {
    if (lockKey) {
      await getRedisPublisher().del(lockKey);
    }
    if (rateLimitKey) {
      await getRedisPublisher().expire(rateLimitKey, 60);
    }
  }
}
