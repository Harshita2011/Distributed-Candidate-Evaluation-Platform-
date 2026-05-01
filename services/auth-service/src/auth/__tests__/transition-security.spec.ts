process.env.AUTH_SERVICE_PORT = '4001';
process.env.DATABASE_URL = 'postgresql://test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);
process.env.JWT_TRANSITION_SECRET = 'b'.repeat(32);
process.env.EMPLOYER_EMAIL = 'employer@zetheta.dev';
process.env.EMPLOYER_PASSWORD = 'Password@123';

const mockGet = jest.fn();
const mockDel = jest.fn();
const mockSet = jest.fn();
const mockUsedNonceCreate = jest.fn();

jest.mock('ioredis', () =>
  jest.fn().mockImplementation(() => ({
    get: mockGet,
    del: mockDel,
    set: mockSet,
  })),
);

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn().mockImplementation(() => ({
    usedNonce: { create: mockUsedNonceCreate },
    candidate: { findUnique: jest.fn(), create: jest.fn() },
  })),
}));

const mockJwtVerify = jest.fn();
jest.mock('jose', () => {
  const actual = jest.requireActual('jose');
  return { ...actual, jwtVerify: (...args: unknown[]) => mockJwtVerify(...args) };
});

import { AuthService } from '../auth.service';

describe('transition token security', () => {
  const service = new AuthService();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('blocks replay when nonce is missing', async () => {
    mockJwtVerify.mockResolvedValue({ payload: { nonce: 'n1', sessionId: 's1', candidateId: 'c1', exp: 999999 } });
    mockGet.mockResolvedValue(null);

    await expect(service.verifyTransitionToken('token')).rejects.toThrow(
      'Transition token already used or expired',
    );
  });

  it('rejects expired or invalid transition token signature', async () => {
    mockJwtVerify.mockRejectedValue(new Error('jwt expired'));
    await expect(service.verifyTransitionToken('token')).rejects.toThrow('Invalid transition token');
  });

  it('blocks replay when nonce consume fails', async () => {
    mockJwtVerify.mockResolvedValue({ payload: { nonce: 'n1', sessionId: 's1', candidateId: 'c1', exp: 999999 } });
    mockGet.mockResolvedValue('s1');
    mockDel.mockResolvedValue(0);

    await expect(service.verifyTransitionToken('token')).rejects.toThrow('Transition token already consumed');
  });

  it('verifies and invalidates nonce exactly once', async () => {
    mockJwtVerify.mockResolvedValue({ payload: { nonce: 'n1', sessionId: 's1', candidateId: 'c1', exp: 999999 } });
    mockGet.mockResolvedValue('s1');
    mockDel.mockResolvedValue(1);

    const result = await service.verifyTransitionToken('token');
    expect(result.valid).toBe(true);
    expect(mockUsedNonceCreate).toHaveBeenCalledTimes(1);
  });
});
