import { WorkerApp } from './worker/worker.app';
import { collectDefaultMetrics, register } from 'prom-client';
import { createServer } from 'http';
import * as Sentry from '@sentry/node';
import { workerEnv } from './env';

const app = new WorkerApp();
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
  });
}
void app.start();
collectDefaultMetrics();

const server = createServer(async (_req, res) => {
  res.setHeader('Content-Type', register.contentType);
  res.writeHead(200);
  res.end(await register.metrics());
}).listen(workerEnv.metricsPort, '0.0.0.0');

const shutdown = async () => {
  await app.stop();
  server.close();
};

process.on('SIGTERM', () => {
  void shutdown();
});
process.on('SIGINT', () => {
  void shutdown();
});
