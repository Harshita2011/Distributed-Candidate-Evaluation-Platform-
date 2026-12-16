process.env.API_GATEWAY_PORT = '4000';
process.env.AUTH_SERVICE_URL = 'http://localhost:4001';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);

import { EmployerAuthGuard, JWT_AUDIENCE, JWT_ISSUER } from '../auth.guard';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { SignJWT } from 'jose';

describe('EmployerAuthGuard', () => {
  let guard: EmployerAuthGuard;
  const secret = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET);

  beforeEach(() => {
    guard = new EmployerAuthGuard();
  });

  const createMockContext = (authHeader?: string) => {
    const request: { headers: Record<string, string | undefined>; user?: unknown } = {
      headers: {
        authorization: authHeader,
      },
    };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      request,
    };
  };

  it('throws UnauthorizedException when authorization header is missing', async () => {
    const { switchToHttp } = createMockContext(undefined);
    await expect(guard.canActivate({ switchToHttp } as unknown as ExecutionContext)).rejects.toThrow(
      'Missing authorization header',
    );
  });

  it('throws UnauthorizedException when authorization header does not start with Bearer', async () => {
    const { switchToHttp } = createMockContext('Basic 123456');
    await expect(guard.canActivate({ switchToHttp } as unknown as ExecutionContext)).rejects.toThrow(
      'Missing authorization header',
    );
  });

  it('rejects candidate token attempting to access employer endpoint', async () => {
    const candidateToken = await new SignJWT({
      email: 'candidate@zetheta.dev',
      type: 'access',
      role: 'candidate',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('cand-1')
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secret);

    const { switchToHttp } = createMockContext(`Bearer ${candidateToken}`);
    await expect(guard.canActivate({ switchToHttp } as unknown as ExecutionContext)).rejects.toThrow(
      'Employer role required',
    );
  });

  it('rejects employer token signed with wrong secret or tampering', async () => {
    const wrongSecret = new TextEncoder().encode('b'.repeat(32));
    const forgedToken = await new SignJWT({
      email: 'employer@zetheta.dev',
      type: 'access',
      role: 'employer',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('employer')
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(wrongSecret);

    const { switchToHttp } = createMockContext(`Bearer ${forgedToken}`);
    await expect(guard.canActivate({ switchToHttp } as unknown as ExecutionContext)).rejects.toThrow(
      'Invalid access token',
    );
  });

  it('rejects employer token with wrong audience', async () => {
    const wrongAudToken = await new SignJWT({
      email: 'employer@zetheta.dev',
      type: 'access',
      role: 'employer',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('employer')
      .setIssuer(JWT_ISSUER)
      .setAudience('wrong-aud')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secret);

    const { switchToHttp } = createMockContext(`Bearer ${wrongAudToken}`);
    await expect(guard.canActivate({ switchToHttp } as unknown as ExecutionContext)).rejects.toThrow(
      'Invalid access token',
    );
  });

  it('allows valid employer token and attaches user payload to request', async () => {
    const validEmployerToken = await new SignJWT({
      email: 'employer@zetheta.dev',
      type: 'access',
      role: 'employer',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('employer')
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secret);

    const { switchToHttp, request } = createMockContext(`Bearer ${validEmployerToken}`);
    const allowed = await guard.canActivate({ switchToHttp } as unknown as ExecutionContext);
    expect(allowed).toBe(true);
    expect(request.user).toBeDefined();
    expect((request.user as Record<string, unknown>).role).toBe('employer');
    expect((request.user as Record<string, unknown>).email).toBe('employer@zetheta.dev');
  });
});

