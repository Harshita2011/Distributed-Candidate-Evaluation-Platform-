import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { AuthProxyController } from './auth-proxy/auth-proxy.controller';
import { AuthProxyService } from './auth-proxy/auth-proxy.service';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { RealtimeSubscriber } from './realtime/realtime.subscriber';
import { MetricsController } from './common/metrics.controller';
import { EmployerAuthGuard } from './auth/auth.guard';
import { DlqService } from './dashboard/dlq.service';

@Module({
  imports: [],
  controllers: [DashboardController, AuthProxyController, MetricsController],
  providers: [
    DashboardService,
    DlqService,
    AuthProxyService,
    RealtimeGateway,
    RealtimeSubscriber,
    EmployerAuthGuard,
  ],
})
export class AppModule {}
