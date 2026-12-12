import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

// Signing key from environment variable or cryptographically random in-memory fallback
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface JwtPayload {
  userId: number;
  email: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signJwt(userId: number, email: string, ttlSeconds = 60 * 60 * 24): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payloadObj: JwtPayload = {
    userId,
    email,
    iat: now,
    exp: now + ttlSeconds,
  };
  const payload = base64UrlEncode(JSON.stringify(payloadObj));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${signature}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest()
  );
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(payload)) as JwtPayload;
    if (typeof parsed.userId !== 'number' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface SupabaseVerifiedUser {
  id: string;
  email: string;
  fullName: string;
  currencyCode: 'INR' | 'USD' | 'EUR' | 'GBP';
  createdAt: string;
}

async function verifySupabaseAccessToken(token: string): Promise<SupabaseVerifiedUser | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  try {
    const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      id?: string;
      email?: string;
      created_at?: string;
      user_metadata?: { full_name?: string; currency_code?: string };
    };
    if (!data?.id || !data?.email) return null;
    const rawCur = data.user_metadata?.currency_code;
    const currencyCode =
      rawCur === 'USD' || rawCur === 'EUR' || rawCur === 'GBP' ? rawCur : 'INR';
    return {
      id: data.id,
      email: data.email,
      fullName: data.user_metadata?.full_name?.trim() || data.email.split('@')[0],
      currencyCode,
      createdAt: data.created_at || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    userId: string | number;
    email: string;
    authProvider: 'demo' | 'supabase';
    accessToken?: string;
    fullName?: string;
    currencyCode?: 'INR' | 'USD' | 'EUR' | 'GBP';
    createdAt?: string;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();

  // 1. Check local Demo/HMAC JWT first
  const payload = verifyJwt(token);
  if (payload) {
    req.authUser = {
      userId: payload.userId,
      email: payload.email,
      authProvider: 'demo',
    };
    next();
    return;
  }

  // 2. Otherwise verify against Supabase Auth /auth/v1/user
  const supaUser = await verifySupabaseAccessToken(token);
  if (supaUser) {
    req.authUser = {
      userId: supaUser.id,
      email: supaUser.email,
      authProvider: 'supabase',
      accessToken: token,
      fullName: supaUser.fullName,
      currencyCode: supaUser.currencyCode,
      createdAt: supaUser.createdAt,
    };
    next();
    return;
  }

  res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
}
