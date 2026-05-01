import { Injectable, UnauthorizedException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import { EmployerLoginDto, LoginDto, RegisterDto, TransitionDto } from './dto';
import { getTransitionExpiry, TRANSITION_TTL_SECONDS } from './token.util';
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

@Injectable()
export class AuthService {
  private readonly accessSecret = new TextEncoder().encode(authEnv.accessSecret);
  private readonly transitionSecret = new TextEncoder().encode(authEnv.transitionSecret);

  async register(dto: RegisterDto) {
    const existing = await prisma.candidate.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Candidate already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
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
    if (dto.email !== authEnv.employerEmail || dto.password !== authEnv.employerPassword) {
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
      aud: 'assessment-engine',
    })
      .setProtectedHeader({ alg: 'HS256' })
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
          audience: 'assessment-engine',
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
    const nonceValue = await redis.get(nonceKey);
    if (!nonceValue) {
      transitionVerifyFailureCounter.inc();
      throw new UnauthorizedException('Transition token already used or expired');
    }

    if (nonceValue !== sessionId) {
      transitionVerifyFailureCounter.inc();
      throw new UnauthorizedException('Session mismatch');
    }

    const deleted = await redis.del(nonceKey);
    if (!deleted) {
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
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(this.accessSecret);
  }

  private async signEmployerAccessToken(email: string): Promise<string> {
    return new SignJWT({ email, type: 'access', role: 'employer' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('employer')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(this.accessSecret);
  }

  private async verifyAccessToken(token: string) {
    try {
      const { payload } = await jwtVerify(token, this.accessSecret);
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
