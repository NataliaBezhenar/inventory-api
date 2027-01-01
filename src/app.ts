import express from 'express';
import type { Db } from './db/client.js';
import { healthRouter } from './routes/health.js';

export interface AppDeps {
  db: Db;
}

export function createApp({ db }: AppDeps) {
  const app = express();
  app.use(healthRouter(db));
  return app;
}
