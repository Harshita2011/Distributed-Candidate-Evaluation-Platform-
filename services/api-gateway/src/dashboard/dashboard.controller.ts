import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { EmployerAuthGuard } from '../auth/auth.guard';
import { DlqService } from './dlq.service';
import { Post } from '@nestjs/common';

@Controller('employer')
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly dlqService: DlqService,
  ) {}

  @UseGuards(EmployerAuthGuard)
  @Get('funnel')
  async funnel() {
    return this.dashboardService.getFunnel();
  }

  @UseGuards(EmployerAuthGuard)
  @Get('candidates')
  async candidates(
    @Query('search') search?: string,
    @Query('status') status?: 'APPLIED' | 'ATTEMPTED' | 'EVALUATED',
  ) {
    return this.dashboardService.getCandidates({ search, status });
  }

  @UseGuards(EmployerAuthGuard)
  @Get('scores/:applicationId')
  async score(@Param('applicationId') applicationId: string) {
    return this.dashboardService.getScore(applicationId);
  }

  @UseGuards(EmployerAuthGuard)
  @Get('dlq')
  async dlq(@Query('limit') limit?: string) {
    return this.dlqService.list(limit ? Number(limit) : 50);
  }

  @UseGuards(EmployerAuthGuard)
  @Post('dlq/replay/:id')
  async replay(@Param('id') id: string) {
    return this.dlqService.replayOne(id);
  }

  @UseGuards(EmployerAuthGuard)
  @Post('dlq/replay-all')
  async replayAll(@Query('limit') limit?: string) {
    return this.dlqService.replayAll(limit ? Number(limit) : 50);
  }

  @Get('health')
  health() {
    return { status: 'ok', service: 'api-gateway' };
  }
}
