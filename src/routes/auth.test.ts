import { createHash } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { createDb } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { eq } from 'drizzle-orm';

function setup() {
  const { db } = createDb(':memory:');
  return createApp({ db });
}

function setupWithDb() {
  const { db } = createDb(':memory:');
  return { app: createApp({ db }), db };
}

describe('POST /auth/register', () => {
  it('creates an Employee and responds 201 with id and email, without a cookie', async () => {
    const app = setup();

    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'anna@example.com', password: 'correct-horse' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      email: 'anna@example.com',
    });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('never returns the password or its hash', async () => {
    const app = setup();

    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'anna@example.com', password: 'correct-horse' });

    expect(res.text).not.toContain('correct-horse');
    expect(res.text).not.toContain('argon2');
    expect(Object.keys(res.body).sort()).toEqual(['email', 'id']);
  });

  it('trims and lowercases the email, so a differently-written duplicate conflicts', async () => {
    const app = setup();

    const first = await request(app)
      .post('/auth/register')
      .send({ email: 'Foo@Example.com ', password: 'correct-horse' });
    const second = await request(app)
      .post('/auth/register')
      .send({ email: 'foo@example.com', password: 'another-pass' });

    expect(first.status).toBe(201);
    expect(first.body.email).toBe('foo@example.com');
    expect(second.status).toBe(409);
  });

  it.each([
    ['an invalid email', { email: 'not-an-email', password: 'correct-horse' }],
    ['a missing email', { password: 'correct-horse' }],
    [
      'a password of 7 characters',
      { email: 'a@example.com', password: '1234567' },
    ],
    [
      'a password of 129 characters',
      { email: 'a@example.com', password: 'x'.repeat(129) },
    ],
    ['a missing password', { email: 'a@example.com' }],
  ])('responds 400 with an error message for %s', async (_name, body) => {
    const app = setup();

    const res = await request(app).post('/auth/register').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it('accepts passwords of exactly 8 and 128 characters', async () => {
    const app = setup();

    const short = await request(app)
      .post('/auth/register')
      .send({ email: 'a@example.com', password: 'x'.repeat(8) });
    const long = await request(app)
      .post('/auth/register')
      .send({ email: 'b@example.com', password: 'x'.repeat(128) });

    expect(short.status).toBe(201);
    expect(long.status).toBe(201);
  });
});

async function register(
  app: ReturnType<typeof setup>,
  email = 'anna@example.com',
  password = 'correct-horse',
) {
  await request(app).post('/auth/register').send({ email, password });
}

describe('POST /auth/login', () => {
  it('responds 200 with id and email and sets a session cookie', async () => {
    const app = setup();
    await register(app);

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'anna@example.com', password: 'correct-horse' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: expect.any(Number),
      email: 'anna@example.com',
    });
    const cookie = String(res.headers['set-cookie']?.[0]);
    expect(cookie).toMatch(/^session=[^;]+/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Max-Age=604800');
    expect(cookie).not.toContain('Secure');
  });

  it('responds 401 Invalid credentials, identical for a wrong password and an unknown email', async () => {
    const app = setup();
    await register(app);

    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ email: 'anna@example.com', password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'correct-horse' });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Invalid credentials' });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
    expect(wrongPassword.text).toBe(unknownEmail.text);
  });

  it.each([
    ['a missing email', { password: 'correct-horse' }],
    ['a missing password', { email: 'anna@example.com' }],
    ['a non-string password', { email: 'anna@example.com', password: 123 }],
    ['an empty body', {}],
  ])('responds 400 for %s', async (_name, body) => {
    const app = setup();

    const res = await request(app).post('/auth/login').send(body);

    expect(res.status).toBe(400);
  });

  it('normalises the email like registration does', async () => {
    const app = setup();
    await register(app);

    const res = await request(app)
      .post('/auth/login')
      .send({ email: '  Anna@Example.COM ', password: 'correct-horse' });

    expect(res.status).toBe(200);
  });

  it('stores only the SHA-256 hash of the token and a fixed 7-day expiry', async () => {
    const { app, db } = setupWithDb();
    await register(app);
    const before = Date.now();

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'anna@example.com', password: 'correct-horse' });

    const token = /^session=([^;]+)/.exec(
      String(res.headers['set-cookie']?.[0]),
    )![1];
    const rows = db.select().from(sessions).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token);
    expect(rows[0].tokenHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    const week = 7 * 24 * 60 * 60 * 1000;
    expect(rows[0].expiresAt.getTime()).toBeGreaterThanOrEqual(before + week);
    expect(rows[0].expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + week);
  });

  it('creates an independent Session on every login', async () => {
    const { app, db } = setupWithDb();
    await register(app);
    const body = { email: 'anna@example.com', password: 'correct-horse' };

    const first = await request(app).post('/auth/login').send(body);
    const second = await request(app).post('/auth/login').send(body);

    expect(first.headers['set-cookie']?.[0]).not.toBe(
      second.headers['set-cookie']?.[0],
    );
    expect(db.select().from(sessions).all()).toHaveLength(2);
  });

  it('marks the cookie Secure in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const app = setup();
      await register(app);

      const res = await request(app)
        .post('/auth/login')
        .send({ email: 'anna@example.com', password: 'correct-horse' });

      expect(String(res.headers['set-cookie']?.[0])).toContain('Secure');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('deleting an Employee directly in the database deletes their Sessions', async () => {
    const { app, db } = setupWithDb();
    await register(app);
    await request(app)
      .post('/auth/login')
      .send({ email: 'anna@example.com', password: 'correct-horse' });
    expect(db.select().from(sessions).all()).toHaveLength(1);

    db.delete(users).where(eq(users.email, 'anna@example.com')).run();

    expect(db.select().from(sessions).all()).toHaveLength(0);
  });
});

async function login(
  app: ReturnType<typeof setup>,
  email = 'anna@example.com',
) {
  const res = await request(app)
    .post('/auth/login')
    .send({ email, password: 'correct-horse' });
  return String(res.headers['set-cookie']?.[0]).split(';')[0];
}

describe('POST /auth/logout', () => {
  it('responds 401 without a cookie', async () => {
    const app = setup();

    const res = await request(app).post('/auth/logout');

    expect(res.status).toBe(401);
  });

  it('responds 204, deletes that Session row and clears the cookie', async () => {
    const { app, db } = setupWithDb();
    await register(app);
    const cookie = await login(app);
    expect(db.select().from(sessions).all()).toHaveLength(1);

    const res = await request(app).post('/auth/logout').set('Cookie', cookie);

    expect(res.status).toBe(204);
    expect(db.select().from(sessions).all()).toHaveLength(0);
    const cleared = String(res.headers['set-cookie']?.[0]);
    expect(cleared).toMatch(/^session=;/);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cleared).toContain('Path=/');
  });

  it.each([
    ['an unknown token', 'session=not-a-real-token'],
    ['an empty token', 'session='],
    ['a malformed cookie header', 'garbage;;=='],
    ['only other cookies', 'theme=dark'],
  ])('responds 401 for %s', async (_name, cookie) => {
    const app = setup();

    const res = await request(app).post('/auth/logout').set('Cookie', cookie);

    expect(res.status).toBe(401);
  });

  it('responds 401 when repeated with the same cookie', async () => {
    const app = setup();
    await register(app);
    const cookie = await login(app);

    const first = await request(app).post('/auth/logout').set('Cookie', cookie);
    const second = await request(app)
      .post('/auth/logout')
      .set('Cookie', cookie);

    expect(first.status).toBe(204);
    expect(second.status).toBe(401);
  });

  it('ends only the current Session, not another of the same Employee', async () => {
    const { app, db } = setupWithDb();
    await register(app);
    const first = await login(app);
    const second = await login(app);

    await request(app).post('/auth/logout').set('Cookie', first);

    expect(db.select().from(sessions).all()).toHaveLength(1);
    const res = await request(app).post('/auth/logout').set('Cookie', second);
    expect(res.status).toBe(204);
  });
});

describe('requireAuth', () => {
  it('responds 401 to an expired Session and deletes its row', async () => {
    const { app, db } = setupWithDb();
    await register(app);
    const cookie = await login(app);
    db.update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .run();

    const res = await request(app).post('/auth/logout').set('Cookie', cookie);

    expect(res.status).toBe(401);
    expect(db.select().from(sessions).all()).toHaveLength(0);
  });

  it('protects a route mounted after the public ones, and exposes the Employee on req.user', async () => {
    const app = setup();
    app.get('/throwaway', (req, res) => {
      res.json({ email: req.user?.email });
    });
    await register(app);
    const cookie = await login(app);

    const anonymous = await request(app).get('/throwaway');
    const authed = await request(app).get('/throwaway').set('Cookie', cookie);

    expect(anonymous.status).toBe(401);
    expect(authed.status).toBe(200);
    expect(authed.body).toEqual({ email: 'anna@example.com' });
  });

  it('keeps register and login reachable without a cookie', async () => {
    const app = setup();

    const registered = await request(app)
      .post('/auth/register')
      .send({ email: 'anna@example.com', password: 'correct-horse' });
    const loggedIn = await request(app)
      .post('/auth/login')
      .send({ email: 'anna@example.com', password: 'correct-horse' });

    expect(registered.status).toBe(201);
    expect(loggedIn.status).toBe(200);
  });
});

describe('GET /health', () => {
  it('stays public after auth routes are added', async () => {
    const app = setup();

    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
  });
});
