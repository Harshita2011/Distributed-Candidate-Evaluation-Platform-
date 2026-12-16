process.env.AUTH_SERVICE_PORT = '4001';
process.env.DATABASE_URL = 'postgresql://test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);
process.env.JWT_TRANSITION_SECRET = 'b'.repeat(32);
process.env.EMPLOYER_EMAIL = 'employer@zetheta.dev';
process.env.EMPLOYER_PASSWORD = 'Password@123';

const mockPrisma = {
  usedNonce: { create: jest.fn() },
  candidate: { findUnique: jest.fn(), create: jest.fn() },
};

const mockRedis = {
  get: jest.fn(),
  del: jest.fn(),
  set: jest.fn(),
  eval: jest.fn(),
};

jest.mock('ioredis', () => jest.fn().mockImplementation(() => mockRedis));
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn().mockImplementation(() => mockPrisma),
}));

import { AuthService } from '../auth.service';
import { JWT_AUDIENCE, JWT_ISSUER, TRANSITION_AUDIENCE } from '../token.util';
import { SignJWT } from 'jose';

describe('Auth Security & JWT Claims Validation', () => {
  let service: AuthService;
  const accessSecret = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET);
  const transitionSecret = new TextEncoder().encode(process.env.JWT_TRANSITION_SECRET);

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService();
  });

  describe('Employer Authentication', () => {
    it('accepts valid employer credentials', async () => {
      const result = await service.employerLogin({
        email: 'employer@zetheta.dev',
        password: 'Password@123',
      });
      expect(result.role).toBe('employer');
      expect(result.email).toBe('employer@zetheta.dev');
      expect(result.accessToken).toBeDefined();
    });

    it('rejects wrong employer password without enumeration', async () => {
      await expect(
        service.employerLogin({
          email: 'employer@zetheta.dev',
          password: 'WrongPassword123!',
        }),
      ).rejects.toThrow('Invalid employer credentials');
    });

    it('rejects unknown employer email', async () => {
      await expect(
        service.employerLogin({
          email: 'intruder@evil.corp',
          password: 'Password@123',
        }),
      ).rejects.toThrow('Invalid employer credentials');
    });
  });

  describe('Candidate Login & Registration', () => {
    it('rejects login for non-existent candidate without enumeration', async () => {
      mockPrisma.candidate.findUnique.mockResolvedValue(null);
      await expect(
        service.login({
          email: 'unknown@zetheta.dev',
          password: 'Password@123',
        }),
      ).rejects.toThrow('Invalid credentials');
    });

    it('prevents email enumeration on registration conflict', async () => {
      mockPrisma.candidate.findUnique.mockResolvedValue({ id: 'c1', email: 'existing@zetheta.dev' });
      await expect(
        service.register({
          name: 'Jane Doe',
          email: 'existing@zetheta.dev',
          password: 'Password@123',
        }),
      ).rejects.toThrow('Unable to register candidate with the provided email');
    });
  });

  describe('JWT Audience and Issuer Restrictions', () => {
    it('rejects access tokens with wrong audience', async () => {
      const wrongAudToken = await new SignJWT({
        email: 'candidate@zetheta.dev',
        type: 'access',
        role: 'candidate',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('cand-123')
        .setIssuer(JWT_ISSUER)
        .setAudience('wrong-aud')
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(accessSecret);

      await expect(
        service.createTransitionToken(
          {
            candidateId: 'cand-123',
            sessionId: 'sess-123',
          },
          `Bearer ${wrongAudToken}`,
        ),
      ).rejects.toThrow('Invalid access token');
    });

    it('rejects access tokens with wrong issuer', async () => {
      const wrongIssToken = await new SignJWT({
        email: 'candidate@zetheta.dev',
        type: 'access',
        role: 'candidate',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('cand-123')
        .setIssuer('untrusted-issuer')
        .setAudience(JWT_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(accessSecret);

      await expect(
        service.createTransitionToken(
          {
            candidateId: 'cand-123',
            sessionId: 'sess-123',
          },
          `Bearer ${wrongIssToken}`,
        ),
      ).rejects.toThrow('Invalid access token');
    });

    it('rejects transition token when candidateId does not match sub claim', async () => {
      const validToken = await new SignJWT({
        email: 'candidate@zetheta.dev',
        type: 'access',
        role: 'candidate',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('legit-candidate-id')
        .setIssuer(JWT_ISSUER)
        .setAudience(JWT_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(accessSecret);

      await expect(
        service.createTransitionToken(
          {
            candidateId: 'attacker-candidate-id',
            sessionId: 'sess-123',
          },
          `Bearer ${validToken}`,
        ),
      ).rejects.toThrow('Candidate mismatch');
    });
  });

  describe('Atomic Nonce & Replay Protection', () => {
    it('consumes nonce atomically via Redis Lua script', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await new SignJWT({
        candidateId: 'c1',
        sessionId: 's1',
        nonce: 'n1',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(JWT_ISSUER)
        .setAudience(TRANSITION_AUDIENCE)
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(transitionSecret);

      mockRedis.eval.mockResolvedValue(1);

      const result = await service.verifyTransitionToken(token);
      expect(result.valid).toBe(true);
      expect(result.nonce).toBe('n1');
      expect(mockPrisma.usedNonce.create).toHaveBeenCalledTimes(1);
      expect(mockRedis.eval).toHaveBeenCalledWith(
        expect.stringContaining('redis.call("get", KEYS[1])'),
        1,
        'nonce:n1',
        's1',
      );
    });

    it('rejects concurrent second consumption atomically (eval returns 0)', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await new SignJWT({
        candidateId: 'c1',
        sessionId: 's1',
        nonce: 'n1',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(JWT_ISSUER)
        .setAudience(TRANSITION_AUDIENCE)
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(transitionSecret);

      // First call got 1, second concurrent call gets 0
      mockRedis.eval.mockResolvedValue(0);

      await expect(service.verifyTransitionToken(token)).rejects.toThrow(
        'Transition token already used or expired',
      );
      expect(mockPrisma.usedNonce.create).not.toHaveBeenCalled();
    });

    it('rejects session mismatch atomically (eval returns -1)', async () => {
      const now = Math.floor(Date.now() / 1000);
      const token = await new SignJWT({
        candidateId: 'c1',
        sessionId: 'stolen-session',
        nonce: 'n1',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(JWT_ISSUER)
        .setAudience(TRANSITION_AUDIENCE)
        .setIssuedAt(now)
        .setExpirationTime(now + 60)
        .sign(transitionSecret);

      mockRedis.eval.mockResolvedValue(-1);

      await expect(service.verifyTransitionToken(token)).rejects.toThrow('Session mismatch');
    });
  });
});
