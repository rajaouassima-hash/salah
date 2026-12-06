import crypto from 'crypto';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { getUserById, hashPassword, makeId, verifyPassword } from './db';
import type { UserProfile } from '../src/types/adhd';

export const SESSION_COOKIE_NAME = 'focusos_session';
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 14;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AuthenticatedRequest extends Request {
  authUser?: UserProfile;
  sessionToken?: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    let val = rawVal;
    try {
      val = decodeURIComponent(rawVal);
    } catch {
      val = rawVal;
    }
    if (key) result[key] = val;
  }
  return result;
}

export function extractSessionToken(req: Request): {
  token: string | undefined;
  viaCookie: boolean;
} {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  if (bearer) return { token: bearer, viaCookie: false };
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  return { token: cookieToken, viaCookie: Boolean(cookieToken) };
}

export function isHttpsRequest(req?: Request): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  if (!req) return false;
  if (req.secure) return true;
  const fwdProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (fwdProto === 'https') return true;
  const origin = req.get('origin')?.toLowerCase() ?? '';
  if (origin.startsWith('https://')) return true;
  const referer = req.get('referer')?.toLowerCase() ?? '';
  if (referer.startsWith('https://')) return true;
  return false;
}

function buildCookieOptions(req?: Request): CookieOptions & { partitioned?: boolean } {
  const https = isHttpsRequest(req);
  if (https) {
    return {
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      partitioned: true,
      path: '/',
    };
  }
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: '/',
  };
}

export function createSession(db: DatabaseSync, userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_MAX_AGE_MS);
  db.prepare(
    'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(token, userId, expires.toISOString(), now.toISOString());
  return token;
}

export function deleteSession(db: DatabaseSync, token: string | undefined): void {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserFromSessionToken(
  db: DatabaseSync,
  token: string | undefined
): UserProfile | null {
  if (!token || typeof token !== 'string') return null;
  const row = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?')
    .get(token) as { user_id: string; expires_at: string } | undefined;
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  const user = getUserById(db, row.user_id);
  if (!user) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return user;
}

export function registerUser(
  db: DatabaseSync,
  email: string,
  name: string,
  password: string
): UserProfile {
  if (typeof email !== 'string' || typeof name !== 'string' || typeof password !== 'string') {
    throw new Error('Valid email, name, and password are required.');
  }
  const normalizedEmail = normalizeEmail(email);
  const trimmedName = name.trim();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!trimmedName) {
    throw new Error('Name is required.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE lower(trim(email)) = ?')
    .get(normalizedEmail);
  if (existing) {
    throw new Error('An account with that email already exists.');
  }

  const id = makeId('u');
  const now = new Date().toISOString();
  try {
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, role, theme, default_focus_minutes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, normalizedEmail, trimmedName, hashPassword(password), 'Owner', 'light', 25, now);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('unique')) {
      throw new Error('An account with that email already exists.');
    }
    throw err;
  }

  return getUserById(db, id)!;
}

export function authenticateCredentials(
  db: DatabaseSync,
  email: string,
  password: string
): UserProfile | null {
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || !password) return null;

  const row = db
    .prepare('SELECT id, password_hash FROM users WHERE lower(trim(email)) = ?')
    .get(normalizedEmail) as { id: string; password_hash: string } | undefined;
  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;
  return getUserById(db, row.id);
}

export function setSessionCookie(res: Response, token: string, req?: Request): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...buildCookieOptions(req),
    maxAge: SESSION_MAX_AGE_MS,
  });
}

export function clearSessionCookie(res: Response, req?: Request): void {
  res.clearCookie(SESSION_COOKIE_NAME, buildCookieOptions(req));
}

export function verifyCsrfProtection(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  // Requests using Authorization: Bearer are not vulnerable to ambient cookie CSRF
  if (req.headers.authorization?.startsWith('Bearer ')) return true;

  // Require custom X-Requested-With header or same-host Origin/Referer on cookie mutations
  if (req.get('x-requested-with') === 'FocusOS') return true;

  const host = (req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const origin = req.get('origin');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  const referer = req.get('referer');
  if (referer && host) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      if (refHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function createRequireAuth(db: DatabaseSync) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const { token, viaCookie } = extractSessionToken(req);
    const user = getUserFromSessionToken(db, token);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (viaCookie && !verifyCsrfProtection(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    req.authUser = user;
    req.sessionToken = token;
    next();
  };
}
