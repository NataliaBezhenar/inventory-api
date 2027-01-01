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

async function createProduct(
  app: Parameters<typeof request>[0],
  cookie: string[],
) {
  const res = await request(app)
    .post('/products')
    .set('Cookie', cookie)
    .send({ name: 'Bolt', sku: 'A', unit: 'pcs' });
  return res.body.id as number;
}

describe('PATCH /products/:id', () => {
  it('renames the Product and GET /products shows the new name', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const res = await request(app)
      .patch(`/products/${id}`)
      .set('Cookie', cookie)
      .send({ name: ' Screw ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id,
      name: 'Screw',
      sku: 'A',
      unit: 'pcs',
      stock: 0,
    });
    const list = await request(app).get('/products').set('Cookie', cookie);
    expect(list.body[0].name).toBe('Screw');
  });

  it.each([[{ name: '' }], [{ name: '  ' }], [{}], [{ name: 5 }]])(
    'responds 400 for invalid body %j',
    async (body) => {
      const { app, cookie } = await setup();
      const id = await createProduct(app, cookie);
      const res = await request(app)
        .patch(`/products/${id}`)
        .set('Cookie', cookie)
        .send(body);
      expect(res.status).toBe(400);
    },
  );

  it('responds 404 for an unknown Product id', async () => {
    const { app, cookie } = await setup();
    const res = await request(app)
      .patch('/products/999')
      .set('Cookie', cookie)
      .send({ name: 'X' });
    expect(res.status).toBe(404);
  });

  it('does not accept SKU or Unit changes', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const res = await request(app)
      .patch(`/products/${id}`)
      .set('Cookie', cookie)
      .send({ name: 'Screw', sku: 'Z', unit: 'kg' });
    expect(res.status).toBe(400);
    const list = await request(app).get('/products').set('Cookie', cookie);
    expect(list.body[0]).toMatchObject({ name: 'Bolt', sku: 'A', unit: 'pcs' });
  });

  it('responds 401 without a Session', async () => {
    const { app } = await setup();
    const res = await request(app).patch('/products/1').send({ name: 'X' });
    expect(res.status).toBe(401);
  });
});

describe('POST /products/:id/receipts', () => {
  it('records a Receipt and returns the Movement', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const before = Date.now();
    const res = await request(app)
      .post(`/products/${id}/receipts`)
      .set('Cookie', cookie)
      .send({ quantity: 5, note: 'delivery' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      type: 'receipt',
      quantity: 5,
      note: 'delivery',
      createdAt: expect.any(String),
      employee: 'anna@example.com',
    });
    expect(Date.parse(res.body.createdAt)).toBeGreaterThanOrEqual(before);
  });

  it('accepts a missing note', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const res = await request(app)
      .post(`/products/${id}/receipts`)
      .set('Cookie', cookie)
      .send({ quantity: 1 });
    expect(res.status).toBe(201);
    expect(res.body.note).toBeNull();
  });

  it('increases Stock in GET /products and in PATCH responses', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const other = await request(app)
      .post('/products')
      .set('Cookie', cookie)
      .send({ name: 'Nut', sku: 'B', unit: 'pcs' });
    for (const quantity of [5, 3]) {
      await request(app)
        .post(`/products/${id}/receipts`)
        .set('Cookie', cookie)
        .send({ quantity });
    }
    const list = await request(app).get('/products').set('Cookie', cookie);
    expect(list.body.map((p: { stock: number }) => p.stock)).toEqual([8, 0]);
    const renamed = await request(app)
      .patch(`/products/${id}`)
      .set('Cookie', cookie)
      .send({ name: 'Screw' });
    expect(renamed.body.stock).toBe(8);
    expect(other.body.stock).toBe(0);
  });

  it.each([[0], [-1], [1.5], ['5'], [null], [undefined]])(
    'responds 400 for quantity %j',
    async (quantity) => {
      const { app, cookie } = await setup();
      const id = await createProduct(app, cookie);
      const res = await request(app)
        .post(`/products/${id}/receipts`)
        .set('Cookie', cookie)
        .send({ quantity });
      expect(res.status).toBe(400);
    },
  );

  it('ignores an employee supplied in the body', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const res = await request(app)
      .post(`/products/${id}/receipts`)
      .set('Cookie', cookie)
      .send({ quantity: 1, employee: 'evil@example.com', userId: 99 });
    expect(res.status).toBe(201);
    expect(res.body.employee).toBe('anna@example.com');
  });

  it('responds 404 for an unknown Product id', async () => {
    const { app, cookie } = await setup();
    const res = await request(app)
      .post('/products/999/receipts')
      .set('Cookie', cookie)
      .send({ quantity: 1 });
    expect(res.status).toBe(404);
  });

  it('responds 401 without a Session', async () => {
    const { app } = await setup();
    const res = await request(app)
      .post('/products/1/receipts')
      .send({ quantity: 1 });
    expect(res.status).toBe(401);
  });
});

describe('POST /products/:id/write-offs', () => {
  async function receive(
    app: Parameters<typeof request>[0],
    cookie: string[],
    id: number,
    quantity: number,
  ) {
    await request(app)
      .post(`/products/${id}/receipts`)
      .set('Cookie', cookie)
      .send({ quantity });
  }

  async function stockOf(app: Parameters<typeof request>[0], cookie: string[]) {
    const list = await request(app).get('/products').set('Cookie', cookie);
    return list.body[0].stock as number;
  }

  it('records a Write-off and returns the Movement', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    await receive(app, cookie, id, 10);
    const before = Date.now();
    const res = await request(app)
      .post(`/products/${id}/write-offs`)
      .set('Cookie', cookie)
      .send({ quantity: 4, note: 'damaged' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      type: 'write_off',
      quantity: 4,
      note: 'damaged',
      createdAt: expect.any(String),
      employee: 'anna@example.com',
    });
    expect(Date.parse(res.body.createdAt)).toBeGreaterThanOrEqual(before);
    expect(await stockOf(app, cookie)).toBe(6);
  });

  it('accepts a missing note', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    await receive(app, cookie, id, 1);
    const res = await request(app)
      .post(`/products/${id}/write-offs`)
      .set('Cookie', cookie)
      .send({ quantity: 1 });
    expect(res.status).toBe(201);
    expect(res.body.note).toBeNull();
  });

  it('allows a Write-off equal to the Stock, leaving 0', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    await receive(app, cookie, id, 5);
    const res = await request(app)
      .post(`/products/${id}/write-offs`)
      .set('Cookie', cookie)
      .send({ quantity: 5 });
    expect(res.status).toBe(201);
    expect(await stockOf(app, cookie)).toBe(0);
  });

  it('responds 409 with the available Stock when exceeding it', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    await receive(app, cookie, id, 5);
    const res = await request(app)
      .post(`/products/${id}/write-offs`)
      .set('Cookie', cookie)
      .send({ quantity: 6 });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('5');
    expect(await stockOf(app, cookie)).toBe(5);
  });

  it('lets only one of two parallel Write-offs succeed', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    await receive(app, cookie, id, 5);
    const results = await Promise.all(
      [0, 1].map(() =>
        request(app)
          .post(`/products/${id}/write-offs`)
          .set('Cookie', cookie)
          .send({ quantity: 3 }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(app, cookie)).toBe(2);
  });

  it.each([[0], [-1], [1.5], ['5'], [null], [undefined]])(
    'responds 400 for quantity %j',
    async (quantity) => {
      const { app, cookie } = await setup();
      const id = await createProduct(app, cookie);
      await receive(app, cookie, id, 5);
      const res = await request(app)
        .post(`/products/${id}/write-offs`)
        .set('Cookie', cookie)
        .send({ quantity });
      expect(res.status).toBe(400);
    },
  );

  it('responds 404 for an unknown Product id', async () => {
    const { app, cookie } = await setup();
    const res = await request(app)
      .post('/products/999/write-offs')
      .set('Cookie', cookie)
      .send({ quantity: 1 });
    expect(res.status).toBe(404);
  });

  it('responds 401 without a Session', async () => {
    const { app } = await setup();
    const res = await request(app)
      .post('/products/1/write-offs')
      .send({ quantity: 1 });
    expect(res.status).toBe(401);
  });
});

describe('GET /products/:id/movements', () => {
  async function movement(
    app: Parameters<typeof request>[0],
    cookie: string[],
    id: number,
    path: 'receipts' | 'write-offs',
    quantity: number,
    note?: string,
  ) {
    await request(app)
      .post(`/products/${id}/${path}`)
      .set('Cookie', cookie)
      .send({ quantity, note });
  }

  it('returns Receipts and Write-offs newest first with the Employee email', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    await movement(app, cookie, id, 'receipts', 10, 'invoice 1');
    await movement(app, cookie, id, 'write-offs', 4);
    const res = await request(app)
      .get(`/products/${id}/movements`)
      .set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: expect.any(Number),
        type: 'write_off',
        quantity: 4,
        note: null,
        createdAt: expect.any(String),
        employee: 'anna@example.com',
      },
      {
        id: expect.any(Number),
        type: 'receipt',
        quantity: 10,
        note: 'invoice 1',
        createdAt: expect.any(String),
        employee: 'anna@example.com',
      },
    ]);
  });

  it('contains only Movements of that Product', async () => {
    const { app, cookie } = await setup();
    const a = await createProduct(app, cookie);
    const b = (
      await request(app)
        .post('/products')
        .set('Cookie', cookie)
        .send({ name: 'Nut', sku: 'NUT-1', unit: 'pcs' })
    ).body.id as number;
    await movement(app, cookie, a, 'receipts', 1);
    await movement(app, cookie, b, 'receipts', 2);
    const res = await request(app)
      .get(`/products/${a}/movements`)
      .set('Cookie', cookie);
    expect(res.body.map((m: { quantity: number }) => m.quantity)).toEqual([1]);
  });

  it('paginates with limit and offset', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    for (const q of [1, 2, 3]) await movement(app, cookie, id, 'receipts', q);
    const res = await request(app)
      .get(`/products/${id}/movements?limit=1&offset=1`)
      .set('Cookie', cookie);
    expect(res.body.map((m: { quantity: number }) => m.quantity)).toEqual([2]);
  });

  it('defaults the limit to 50', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    for (let i = 0; i < 51; i++) await movement(app, cookie, id, 'receipts', 1);
    const res = await request(app)
      .get(`/products/${id}/movements`)
      .set('Cookie', cookie);
    expect(res.body).toHaveLength(50);
  });

  it.each([
    'limit=0',
    'limit=201',
    'limit=abc',
    'limit=1.5',
    'offset=-1',
    'offset=x',
  ])('responds 400 for %s', async (query) => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const res = await request(app)
      .get(`/products/${id}/movements?${query}`)
      .set('Cookie', cookie);
    expect(res.status).toBe(400);
  });

  it('accepts the maximum limit of 200', async () => {
    const { app, cookie } = await setup();
    const id = await createProduct(app, cookie);
    const res = await request(app)
      .get(`/products/${id}/movements?limit=200`)
      .set('Cookie', cookie);
    expect(res.status).toBe(200);
  });

  it('responds 404 for an unknown Product id', async () => {
    const { app, cookie } = await setup();
    const res = await request(app)
      .get('/products/999/movements')
      .set('Cookie', cookie);
    expect(res.status).toBe(404);
  });

  it('responds 401 without a Session', async () => {
    const { app } = await setup();
    const res = await request(app).get('/products/1/movements');
    expect(res.status).toBe(401);
  });
});
