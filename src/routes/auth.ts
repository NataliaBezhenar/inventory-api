import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { sessions, users } from '../db/schema.js';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const normalisedEmail = z.string().trim().toLowerCase();

const registerBody = z.object({
  email: normalisedEmail.pipe(z.email()),
  password: z.string().min(8).max(128),
});

const loginBody = z.object({
  email: normalisedEmail,
  password: z.string().min(1).max(128),
});

// Verified against when the email is unknown, so both failure paths cost
// about the same time.
const dummyHash = argon2.hash('dummy-password-for-timing');

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function validationMessage(error: z.ZodError) {
  return error.issues
    .map((i) => `${i.path.join('.')}: ${i.message}`)
    .join('; ');
}

export function authRouter(db: Db) {
  const router = Router();

  router.post('/auth/register', async (req, res) => {
    const parsed = registerBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: validationMessage(parsed.error) });
      return;
    }
    const { email, password } = parsed.data;
    const passwordHash = await argon2.hash(password);

    try {
      const [user] = db
        .insert(users)
        .values({ email, passwordHash })
        .returning({ id: users.id, email: users.email })
        .all();
      res.status(201).json(user);
    } catch (err) {
      if (isUniqueViolation(err)) {
        res.status(409).json({ error: 'Email already registered' });
        return;
      }
      throw err;
    }
  });

  router.post('/auth/login', async (req, res) => {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: validationMessage(parsed.error) });
      return;
    }
    const { email, password } = parsed.data;

    const user = db.select().from(users).where(eq(users.email, email)).get();
    const valid = user
      ? await argon2.verify(user.passwordHash, password)
      : (await argon2.verify(await dummyHash, password), false);
    if (!user || !valid) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = randomBytes(32).toString('base64url');
    db.insert(sessions)
      .values({
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      })
      .run();

    res.cookie('session', token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_TTL_MS,
    });
    res.status(200).json({ id: user.id, email: user.email });
  });

  return router;
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}
