import type { RequestHandler } from 'express';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { SESSION_COOKIE, sha256 } from '../session.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: { id: number; email: string };
    sessionId?: number;
  }
}

function readSessionToken(header: string | undefined): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    if (part.slice(0, eqIndex).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(eqIndex + 1).trim();
    return value === '' ? undefined : value;
  }
  return undefined;
}

export function requireAuth(db: Db): RequestHandler {
  return (req, res, next) => {
    const unauthorized = () => res.status(401).json({ error: 'Unauthorized' });

    const token = readSessionToken(req.headers.cookie);
    if (!token) return unauthorized();

    const row = db
      .select({
        sessionId: sessions.id,
        expiresAt: sessions.expiresAt,
        userId: users.id,
        email: users.email,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, sha256(token)))
      .get();
    if (!row) return unauthorized();

    if (row.expiresAt.getTime() <= Date.now()) {
      db.delete(sessions).where(eq(sessions.id, row.sessionId)).run();
      return unauthorized();
    }

    req.user = { id: row.userId, email: row.email };
    req.sessionId = row.sessionId;
    next();
  };
}
