import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { RealtimeGateway } from './realtime.gateway';
import { gatewayEnv } from '../env';

@Injectable()
export class RealtimeSubscriber implements OnModuleInit, OnModuleDestroy {
  private readonly redis = new Redis(gatewayEnv.redisUrl);

  constructor(private readonly gateway: RealtimeGateway) {}

  async onModuleInit() {
    await this.redis.subscribe('dashboard-events');
    this.redis.on('message', (_channel, message) => {
      try {
        const parsed = JSON.parse(message) as { event: string; payload: unknown };
        this.gateway.publish(parsed.event, parsed.payload);
      } catch {
        this.gateway.publish('system.error', { message: 'Invalid realtime payload' });
      }
    });
  }

  async onModuleDestroy() {
    await this.redis.unsubscribe('dashboard-events');
    this.redis.disconnect();
  }
}
