import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import * as Sentry from '@sentry/node';
import { gatewayEnv } from './env';

async function bootstrap() {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV ?? 'development',
    });
  }

  const allowedOrigins = process.env.CORS_ALLOWED_ORIGINS
    ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    : [
        'http://localhost:3000',
        'http://localhost:3001',
        'http://localhost:3002',
        'http://localhost:3003',
        'http://localhost:4000',
      ];

  const app = await NestFactory.create(AppModule, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });
  app.enableShutdownHooks();
  app.use(helmet());
  app.use(
    rateLimit({
      windowMs: 60_000,
      max: 240,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  const authProxyLimiter = rateLimit({
    windowMs: 60_000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { statusCode: 429, message: 'Too many authentication requests, please slow down' },
  });
  app.use('/candidate/login', authProxyLimiter);
  app.use('/candidate/register', authProxyLimiter);
  app.use('/candidate/employer/login', authProxyLimiter);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = req.headers['x-request-id']?.toString() ?? randomUUID();
    res.setHeader('x-request-id', requestId);
    const started = Date.now();
    res.on('finish', () => {
      console.log(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          service: 'api-gateway',
          level: 'info',
          requestId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          latencyMs: Date.now() - started,
          message: 'request.completed',
        }),
      );
    });
    next();
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  await app.listen(gatewayEnv.port, '0.0.0.0');
  console.log(`api-gateway listening on ${gatewayEnv.port}`);
}

bootstrap();
