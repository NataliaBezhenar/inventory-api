import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createDb } from './db/client.js';

describe('GET /health', () => {
  it('responds 200 with status ok when the database is reachable', async () => {
    const { db } = createDb(':memory:');
    const app = createApp({ db });

    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('responds 503 with status error when the database is unreachable', async () => {
    const { db, close } = createDb(':memory:');
    close();
    const app = createApp({ db });

    const res = await request(app).get('/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error' });
  });
});
