import { Injectable, BadGatewayException, HttpException } from '@nestjs/common';
import axios from 'axios';
import { gatewayEnv } from '../env';
import { Counter, Gauge } from 'prom-client';
import { CircuitBreaker, CircuitOpenError } from '../common/circuit-breaker';

const circuitStateGauge = new Gauge({
  name: 'auth_proxy_circuit_state',
  help: 'Auth proxy circuit breaker state: 0 closed, 1 half-open, 2 open',
});
const requestFailureCounter = new Counter({
  name: 'auth_proxy_request_failure_total',
  help: 'Auth proxy failed requests',
});
const requestSuccessCounter = new Counter({
  name: 'auth_proxy_request_success_total',
  help: 'Auth proxy successful requests',
});

@Injectable()
export class AuthProxyService {
  private readonly baseUrl = gatewayEnv.authServiceUrl;
  private readonly breaker = new CircuitBreaker(
    gatewayEnv.authCircuitFailureThreshold,
    gatewayEnv.authCircuitResetMs,
  );

  async register(payload: { email: string; password: string; name: string }) {
    return this.forward('/auth/register', payload);
  }

  async login(payload: { email: string; password: string }) {
    return this.forward('/auth/login', payload);
  }

  async employerLogin(payload: { email: string; password: string }) {
    return this.forward('/auth/employer/login', payload);
  }

  async transitionToken(
    payload: { candidateId: string; sessionId: string },
    authorization?: string,
  ) {
    return this.forward('/auth/transition-token', payload, authorization);
  }

  private async forward(path: string, data: unknown, authorization?: string) {
    try {
      this.breaker.assertCanProceed();
    } catch (error) {
      if (error instanceof CircuitOpenError) {
        this.setCircuitMetric();
        throw new BadGatewayException(error.message);
      }
      throw error;
    }

    try {
      const response = await axios.post(`${this.baseUrl}${path}`, data, {
        headers: authorization ? { authorization } : undefined,
        timeout: gatewayEnv.authProxyTimeoutMs,
      });
      this.breaker.onSuccess();
      this.setCircuitMetric();
      requestSuccessCounter.inc();
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response && error.response.status >= 400 && error.response.status < 500) {
        // Upstream auth-service responded normally with a client/auth error; do not trip circuit breaker
        this.breaker.onSuccess();
        this.setCircuitMetric();
        throw new HttpException(error.response.data ?? error.message, error.response.status);
      }
      this.breaker.onFailure();
      this.setCircuitMetric();
      requestFailureCounter.inc();
      if (axios.isAxiosError(error)) {
        throw new BadGatewayException(error.response?.data ?? error.message);
      }
      throw new BadGatewayException('Auth service unavailable');
    }
  }

  private setCircuitMetric() {
    const state = this.breaker.currentState();
    if (state === 'CLOSED') circuitStateGauge.set(0);
    if (state === 'HALF_OPEN') circuitStateGauge.set(1);
    if (state === 'OPEN') circuitStateGauge.set(2);
  }
}
