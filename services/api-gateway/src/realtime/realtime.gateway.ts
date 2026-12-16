import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { UnauthorizedException } from '@nestjs/common';
import { jwtVerify } from 'jose';
import { Server, Socket } from 'socket.io';
import { gatewayEnv } from '../env';
import { JWT_AUDIENCE, JWT_ISSUER } from '../auth/auth.guard';

const allowedOrigins = process.env.CORS_ALLOWED_ORIGINS
  ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((o) => o.trim())
  : [
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:3002',
      'http://localhost:3003',
      'http://localhost:4000',
    ];

@WebSocketGateway({
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
  namespace: '/events',
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private clients = 0;
  private readonly accessSecret = new TextEncoder().encode(gatewayEnv.accessSecret);

  afterInit(server: Server) {
    server.use(async (socket: Socket, next: (err?: Error) => void) => {
      try {
        const headerToken = socket.handshake.headers.authorization;
        const authToken =
          typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : undefined;
        const bearerToken =
          typeof headerToken === 'string' && headerToken.startsWith('Bearer ')
            ? headerToken.slice(7)
            : authToken;

        if (!bearerToken) {
          return next(new UnauthorizedException('Missing authorization token'));
        }

        const payload = (
          await jwtVerify(bearerToken, this.accessSecret, {
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
          })
        ).payload as Record<string, unknown>;

        if (payload.role !== 'employer') {
          return next(new UnauthorizedException('Employer role required'));
        }

        (socket as unknown as { user?: Record<string, unknown> }).user = payload;
        next();
      } catch {
        next(new UnauthorizedException('Invalid access token'));
      }
    });
  }

  async handleConnection(client: Socket) {
    this.clients += 1;
    this.server.emit('gateway.connection_count', { clients: this.clients });
  }

  handleDisconnect(_client: Socket) {
    this.clients = Math.max(0, this.clients - 1);
    this.server.emit('gateway.connection_count', { clients: this.clients });
  }

  publish(eventName: string, payload: unknown) {
    this.server.emit(eventName, payload);
  }

  @SubscribeMessage('ping')
  async ping(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    await this.assertEmployer(client);
    return { event: 'pong', data: body };
  }

  private async assertEmployer(client: Socket): Promise<void> {
    const headerToken = client.handshake.headers.authorization;
    const authToken =
      typeof client.handshake.auth?.token === 'string' ? client.handshake.auth.token : undefined;
    const bearerToken =
      typeof headerToken === 'string' && headerToken.startsWith('Bearer ')
        ? headerToken.slice(7)
        : authToken;
    if (!bearerToken) {
      client.disconnect(true);
      throw new UnauthorizedException('Missing authorization header');
    }

    try {
      const payload = (
        await jwtVerify(bearerToken, this.accessSecret, {
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        })
      ).payload as Record<string, unknown>;
      if (payload.role !== 'employer') {
        client.disconnect(true);
        throw new UnauthorizedException('Employer role required');
      }
    } catch {
      client.disconnect(true);
      throw new UnauthorizedException('Invalid access token');
    }
  }
}
