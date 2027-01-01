import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDb } from '../db/client.js';

function setup() {
  const { db } = createDb(':memory:');
  return createApp({ db });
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

describe('GET /health', () => {
  it('stays public after auth routes are added', async () => {
    const app = setup();

    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
  });
});
