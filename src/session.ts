import { createHash } from 'node:crypto';
import type { CookieOptions } from 'express';

export const SESSION_COOKIE = 'session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

// Attributes must match between setting and clearing the cookie.
export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}
