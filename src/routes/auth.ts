import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';

const registerBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
});

export function authRouter(db: Db) {
  const router = Router();

  router.post('/auth/register', async (req, res) => {
    const parsed = registerBody.safeParse(req.body);
    if (!parsed.success) {
      const message = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      res.status(400).json({ error: message });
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

  return router;
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}
