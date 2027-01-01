import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDb } from '../db/client.js';

async function setup() {
  const { db } = createDb(':memory:');
  const app = createApp({ db });
  await request(app)
    .post('/auth/register')
    .send({ email: 'anna@example.com', password: 'correct-horse' });
  const login = await request(app)
    .post('/auth/login')
    .send({ email: 'anna@example.com', password: 'correct-horse' });
  const cookie = login.headers['set-cookie'] as unknown as string[];
  return { app, cookie };
}

describe('POST /products', () => {
  it('creates a Product with Stock 0 and a normalised SKU', async () => {
    const { app, cookie } = await setup();
    const res = await request(app)
      .post('/products')
      .set('Cookie', cookie)
      .send({ name: 'Bolt', sku: ' ab-1 ', unit: 'pcs' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      name: 'Bolt',
      sku: 'AB-1',
      unit: 'pcs',
      stock: 0,
    });
  });

  it('responds 409 for a duplicate SKU differing in case or spaces', async () => {
    const { app, cookie } = await setup();
    const body = { name: 'Bolt', sku: 'AB-1', unit: 'pcs' };
    await request(app).post('/products').set('Cookie', cookie).send(body);
    const res = await request(app)
      .post('/products')
      .set('Cookie', cookie)
      .send({ ...body, sku: ' ab-1' });
    expect(res.status).toBe(409);
  });

  it.each([
    [{ sku: 'A', unit: 'pcs' }],
    [{ name: '', sku: 'A', unit: 'pcs' }],
    [{ name: 'Bolt', sku: '  ', unit: 'pcs' }],
    [{ name: 'Bolt', sku: 'A' }],
    [{ name: 'Bolt', sku: 'A', unit: '' }],
  ])('responds 400 for invalid body %j', async (body) => {
    const { app, cookie } = await setup();
    const res = await request(app)
      .post('/products')
      .set('Cookie', cookie)
      .send(body);
    expect(res.status).toBe(400);
  });

  it('responds 401 without a Session', async () => {
    const { app } = await setup();
    const res = await request(app)
      .post('/products')
      .send({ name: 'Bolt', sku: 'A', unit: 'pcs' });
    expect(res.status).toBe(401);
  });
});

describe('GET /products', () => {
  it('lists all Products with Stock 0', async () => {
    const { app, cookie } = await setup();
    await request(app)
      .post('/products')
      .set('Cookie', cookie)
      .send({ name: 'Bolt', sku: 'A', unit: 'pcs' });
    await request(app)
      .post('/products')
      .set('Cookie', cookie)
      .send({ name: 'Flour', sku: 'B', unit: 'kg' });
    const res = await request(app).get('/products').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: expect.any(Number), name: 'Bolt', sku: 'A', unit: 'pcs', stock: 0 },
      { id: expect.any(Number), name: 'Flour', sku: 'B', unit: 'kg', stock: 0 },
    ]);
  });

  it('responds with an empty list when there are no Products', async () => {
    const { app, cookie } = await setup();
    const res = await request(app).get('/products').set('Cookie', cookie);
    expect(res.body).toEqual([]);
  });

  it('responds 401 without a Session', async () => {
    const { app } = await setup();
    expect((await request(app).get('/products')).status).toBe(401);
  });
});
