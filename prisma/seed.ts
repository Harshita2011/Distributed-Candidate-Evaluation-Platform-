import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  await prisma.question.createMany({
    data: [
      {
        questionText: 'What is the time complexity of binary search on a sorted array?',
        options: [
          { id: 'A', text: 'O(n)' },
          { id: 'B', text: 'O(log n)' },
          { id: 'C', text: 'O(n log n)' },
          { id: 'D', text: 'O(1)' },
        ],
        correctAnswer: 'B',
      },
      {
        questionText: 'Which data structure uses FIFO ordering?',
        options: [
          { id: 'A', text: 'Stack' },
          { id: 'B', text: 'Tree' },
          { id: 'C', text: 'Queue' },
          { id: 'D', text: 'Heap' },
        ],
        correctAnswer: 'C',
      },
      {
        questionText: 'Which HTTP status code means Unauthorized?',
        options: [
          { id: 'A', text: '200' },
          { id: 'B', text: '401' },
          { id: 'C', text: '403' },
          { id: 'D', text: '500' },
        ],
        correctAnswer: 'B',
      },
    ],
    skipDuplicates: true,
  });

  const passwordHash = await bcrypt.hash('Password@123', 10);

  const candidate = await prisma.candidate.upsert({
    where: { email: 'candidate@zetheta.dev' },
    update: {},
    create: {
      email: 'candidate@zetheta.dev',
      name: 'Sample Candidate',
      passwordHash,
      applications: {
        create: {
          status: 'CREATED',
        },
      },
    },
  });

  console.log('Seeded candidate', candidate.email);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });