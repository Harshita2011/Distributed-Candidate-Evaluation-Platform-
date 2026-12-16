process.env.API_GATEWAY_PORT = '4000';
process.env.AUTH_SERVICE_URL = 'http://localhost:4001';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);

import { BadGatewayException, HttpException } from '@nestjs/common';
import axios from 'axios';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AuthProxyService } = require('../auth-proxy.service') as typeof import('../auth-proxy.service');

describe('AuthProxyService', () => {
  const service = new AuthProxyService();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('forwards 4xx client errors from auth-service with original status code without tripping circuit breaker', async () => {
    const axiosErr = Object.assign(new Error('Request failed with status code 401'), {
      isAxiosError: true,
      response: {
        status: 401,
        data: { statusCode: 401, message: 'Invalid credentials' },
      },
    });
    jest.spyOn(axios, 'post').mockRejectedValue(axiosErr);

    for (let i = 0; i < 6; i++) {
      await expect(service.login({ email: 'a@b.com', password: 'wrong' })).rejects.toThrow(HttpException);
      try {
        await service.login({ email: 'a@b.com', password: 'wrong' });
      } catch (err) {
        expect(err).toBeInstanceOf(HttpException);
        expect((err as HttpException).getStatus()).toBe(401);
      }
    }
  });

  it('maps upstream connectivity errors to BadGatewayException', async () => {
    const networkErr = Object.assign(new Error('connect ECONNREFUSED'), {
      isAxiosError: true,
    });
    jest.spyOn(axios, 'post').mockRejectedValueOnce(networkErr);

    await expect(service.login({ email: 'a@b.com', password: 'secret' })).rejects.toThrow(BadGatewayException);
  });
});
