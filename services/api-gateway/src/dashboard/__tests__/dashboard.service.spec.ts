import { DashboardService } from '../dashboard.service';

describe('DashboardService', () => {
  it('service should be constructable', () => {
    const service = new DashboardService();
    expect(service).toBeDefined();
  });
});