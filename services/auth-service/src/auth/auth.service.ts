import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import Redis from 'ioredis';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { EmployerLoginDto, LoginDto, RegisterDto, TransitionDto } from './dto';
import { getTransitionExpiry, TRANSITION_TTL_SECONDS, JWT_ISSUER, JWT_AUDIENCE, TRANSITION_AUDIENCE } from './token.util';
import { Counter } from 'prom-client';
import { authEnv } from '../env';

const prisma = new PrismaClient();
const redis = new Redis(authEnv.redisUrl);
const transitionIssuedCounter = new Counter({
  name: 'auth_transition_token_issued_total',
  help: 'Total number of transition tokens issued',
});
const transitionVerifyFailureCounter = new Counter({
  name: 'auth_transition_token_verify_failure_total',
  help: 'Total number of transition token verification failures',
});

const isEmailMatch = (emailA: string, emailB: string): boolean => {
  const hashA = createHash('sha256').update(emailA).digest();
  const hashB = createHash('sha256').update(emailB).digest();
  return timingSafeEqual(hashA, hashB);
};

const isPasswordMatch = async (provided: string, expectedOrHash: string): Promise<boolean> => {
  if (expectedOrHash.startsWith('$2a$') || expectedOrHash.startsWith('$2b$')) {
    return bcrypt.compare(provided, expectedOrHash);
  }
  const hashProvided = createHash('sha256').update(provided).digest();
  const hashExpected = createHash('sha256').update(expectedOrHash).digest();
  return timingSafeEqual(hashProvided, hashExpected);
};

@Injectable()
export class AuthService {
  private readonly accessSecret = new TextEncoder().encode(authEnv.accessSecret);
  private readonly transitionSecret = new TextEncoder().encode(authEnv.transitionSecret);

  async register(dto: RegisterDto) {
    const existing = await prisma.candidate.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Unable to register candidate with the provided email');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const candidate = await prisma.candidate.create({
      data: {
        email: dto.email,
        name: dto.name,
        passwordHash,
        applications: {
          create: {
            status: 'CREATED',
          },
        },
      },
    });

    const accessToken = await this.signAccessToken(candidate.id, candidate.email);
    return {
      accessToken,
      candidateId: candidate.id,
      email: candidate.email,
      name: candidate.name,
    };
  }

  async login(dto: LoginDto) {
    const candidate = await prisma.candidate.findUnique({ where: { email: dto.email } });
    if (!candidate) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const matched = await bcrypt.compare(dto.password, candidate.passwordHash);
    if (!matched) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const accessToken = await this.signAccessToken(candidate.id, candidate.email);
    return {
      accessToken,
      candidateId: candidate.id,
      email: candidate.email,
      name: candidate.name,
    };
  }

  async employerLogin(dto: EmployerLoginDto) {
    const emailMatches = isEmailMatch(dto.email, authEnv.employerEmail);
    const passwordMatches = await isPasswordMatch(dto.password, authEnv.employerPassword);

    if (!emailMatches || !passwordMatches) {
      throw new UnauthorizedException('Invalid employer credentials');
    }

    const accessToken = await this.signEmployerAccessToken(dto.email);
    return {
      accessToken,
      email: dto.email,
      role: 'employer',
    };
  }

  async createTransitionToken(dto: TransitionDto, authorization?: string) {
    const accessToken = this.extractBearer(authorization);
    const accessPayload = await this.verifyAccessToken(accessToken);

    if (accessPayload.sub !== dto.candidateId || accessPayload.role !== 'candidate') {
      throw new UnauthorizedException('Candidate mismatch');
    }

    const nonce = randomUUID();
    const now = Math.floor(Date.now() / 1000);
    const exp = getTransitionExpiry(now);

    const token = await new SignJWT({
      candidateId: dto.candidateId,
      sessionId: dto.sessionId,
      nonce,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(JWT_ISSUER)
      .setAudience(TRANSITION_AUDIENCE)
      .setIssuedAt(now)
      .setExpirationTime(exp)
      .sign(this.transitionSecret);

    const ttlSeconds = exp - now;
    await redis.set(`nonce:${nonce}`, dto.sessionId, 'EX', ttlSeconds, 'NX');
    transitionIssuedCounter.inc();

    return {
      token,
      expiresInSeconds: TRANSITION_TTL_SECONDS,
    };
  }

  async verifyTransitionToken(token: string) {
    let payload;
    try {
      payload = (
        await jwtVerify(token, this.transitionSecret, {
          issuer: JWT_ISSUER,
          audience: TRANSITION_AUDIENCE,
        })
      ).payload;
    } catch {
      transitionVerifyFailureCounter.inc();
      throw new UnauthorizedException('Invalid transition token');
    }

    const nonce = String(payload.nonce);
    const sessionId = String(payload.sessionId);
    const candidateId = String(payload.candidateId);

    const nonceKey = `nonce:${nonce}`;
    let result: number;

    if (typeof redis.eval === 'function') {
      const luaScript = `
        local val = redis.call("get", KEYS[1])
        if not val then
          return 0
        end
        if val ~= ARGV[1] then
          return -1
        end
        redis.call("del", KEYS[1])
        return 1
      `;
      result = (await redis.eval(luaScript, 1, nonceKey, sessionId)) as number;
    } else {
      const nonceValue = await redis.get(nonceKey);
      if (!nonceValue) {
        result = 0;
      } else if (nonceValue !== sessionId) {
        result = -1;
      } else {
        const deleted = await redis.del(nonceKey);
        result = deleted ? 1 : -2;
      }
    }

    if (result === 0) {
      transitionVerifyFailureCounter.inc();
      throw new UnauthorizedException('Transition token already used or expired');
    }

    if (result === -1) {
      transitionVerifyFailureCounter.inc();
      throw new UnauthorizedException('Session mismatch');
    }

    if (result === -2) {
      transitionVerifyFailureCounter.inc();
      throw new UnauthorizedException('Transition token already consumed');
    }

    await prisma.usedNonce.create({
      data: {
        nonce,
        expiresAt: new Date((Number(payload.exp) || 0) * 1000),
      },
    });

    return {
      valid: true,
      candidateId,
      sessionId,
      nonce,
    };
  }

  private async signAccessToken(candidateId: string, email: string): Promise<string> {
    return new SignJWT({ email, type: 'access', role: 'candidate' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(candidateId)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(this.accessSecret);
  }

  private async signEmployerAccessToken(email: string): Promise<string> {
    return new SignJWT({ email, type: 'access', role: 'employer' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('employer')
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(this.accessSecret);
  }

  private async verifyAccessToken(token: string) {
    try {
      const { payload } = await jwtVerify(token, this.accessSecret, {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid access token');
    }
  }

  private extractBearer(authorization?: string): string {
    if (!authorization || !authorization.startsWith('Bearer ')) {
      throw new BadRequestException('Missing authorization header');
    }
    return authorization.slice(7);
  }
}
