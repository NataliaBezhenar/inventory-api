import express from 'express';
import type { Db } from './db/client.js';
import { requireAuth } from './middleware/requireAuth.js';
import { authRouter, protectedAuthRouter } from './routes/auth.js';
import { healthRouter } from './routes/health.js';
import { productsRouter } from './routes/products.js';

export interface AppDeps {
  db: Db;
}

export function createApp({ db }: AppDeps) {
  const app = express();
  app.use(express.json());
  app.use(healthRouter(db));
  app.use(authRouter(db));
  app.use(requireAuth(db));
  app.use(protectedAuthRouter(db));
  app.use(productsRouter(db));
  return app;
}
