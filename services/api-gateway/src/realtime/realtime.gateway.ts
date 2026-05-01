import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { UnauthorizedException } from '@nestjs/common';
import { jwtVerify } from 'jose';
import { Server, Socket } from 'socket.io';
import { gatewayEnv } from '../env';

@WebSocketGateway({ cors: { origin: '*' }, namespace: '/events' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private clients = 0;
  private readonly accessSecret = new TextEncoder().encode(gatewayEnv.accessSecret);

  async handleConnection(client: Socket) {
    await this.assertEmployer(client);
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
      const payload = (await jwtVerify(bearerToken, this.accessSecret)).payload as Record<string, unknown>;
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
