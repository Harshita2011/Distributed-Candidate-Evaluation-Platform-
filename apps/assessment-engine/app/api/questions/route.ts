import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
export const dynamic = 'force-dynamic';

export async function GET() {
  const questions = await prisma.question.findMany({ orderBy: { createdAt: 'asc' } });
  const payload = questions.map((question) => ({
    id: question.id,
    questionText: question.questionText,
    options: question.options,
  }));
  return NextResponse.json({ questions: payload });
}
