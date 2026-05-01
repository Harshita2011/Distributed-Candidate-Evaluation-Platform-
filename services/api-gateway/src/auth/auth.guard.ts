import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { jwtVerify } from 'jose';
import type { Request } from 'express';
import { gatewayEnv } from '../env';

@Injectable()
export class EmployerAuthGuard implements CanActivate {
  private readonly accessSecret = new TextEncoder().encode(gatewayEnv.accessSecret);

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing authorization header');
    }

    const token = authHeader.slice(7);
    let payload: Record<string, unknown>;
    try {
      payload = (await jwtVerify(token, this.accessSecret)).payload as Record<string, unknown>;
    } catch {
      throw new UnauthorizedException('Invalid access token');
    }

    if (payload.role !== 'employer') {
      throw new UnauthorizedException('Employer role required');
    }

    return true;
  }
}

