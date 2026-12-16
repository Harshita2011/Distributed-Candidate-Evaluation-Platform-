import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { RealtimeGateway } from './realtime.gateway';
import { gatewayEnv } from '../env';

@Injectable()
export class RealtimeSubscriber implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeSubscriber.name);
  private readonly redis = new Redis(gatewayEnv.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });

  constructor(private readonly gateway: RealtimeGateway) {}

  async onModuleInit() {
    this.redis.on('error', (err) => {
      this.logger.error(`Redis subscriber error: ${err instanceof Error ? err.message : String(err)}`);
    });

    this.redis.on('ready', async () => {
      try {
        await this.redis.subscribe('dashboard-events');
        this.logger.log('Subscribed to dashboard-events channel');
      } catch (err) {
        this.logger.error(`Failed to subscribe to dashboard-events: ${err instanceof Error ? err.message : String(err)}`);
      }
    });

    this.redis.on('message', (_channel, message) => {
      try {
        const parsed = JSON.parse(message) as { event: string; payload: unknown };
        if (parsed.event && parsed.payload) {
          this.gateway.publish(parsed.event, parsed.payload);
        }
      } catch (err) {
        this.logger.warn(`Failed to parse realtime payload: ${err instanceof Error ? err.message : String(err)}`);
      }
    });

    await this.redis.subscribe('dashboard-events');
  }

  async onModuleDestroy() {
    try {
      await this.redis.unsubscribe('dashboard-events');
    } catch {
      // Ignore unsubscribe error on shutdown
    }
    this.redis.disconnect();
  }
}
