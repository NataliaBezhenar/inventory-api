import express from 'express';
import type { Db } from './db/client.js';
import { authRouter } from './routes/auth.js';
import { healthRouter } from './routes/health.js';

export interface AppDeps {
  db: Db;
}

export function createApp({ db }: AppDeps) {
  const app = express();
  app.use(express.json());
  app.use(healthRouter(db));
  app.use(authRouter(db));
  return app;
}
