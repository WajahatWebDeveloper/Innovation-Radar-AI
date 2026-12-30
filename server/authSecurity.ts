import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const CSRF_COOKIE_NAME = 'ir_csrf';
const EMAIL_REGEX = /^[^\s@<>(),;:"'[\]\\]+@[^\s@<>(),;:"'[\]\\]+\.[a-zA-Z]{2,}$/;

// In-memory rate-limit buckets (sliding window)
interface RateBucket {
  timestamps: number[];
}

const loginBuckets = new Map<string, RateBucket>();
const actionBuckets = new Map<string, RateBucket>();

function pruneBucket(bucket: RateBucket, windowMs: number, now: number): number[] {
  const cutoff = now - windowMs;
  const kept = bucket.timestamps.filter((t) => t > cutoff);
  bucket.timestamps = kept;
  return kept;
}

export function isHttpsRequest(req: Request): boolean {
  const proto = (req.get('x-forwarded-proto') || req.protocol || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function issueCsrfToken(req: Request, res: Response): string {
  const cookies = parseCookieHeader(req.headers.cookie);
  const existing = cookies[CSRF_COOKIE_NAME];
  const token =
    existing && /^[a-f0-9]{64}$/.test(existing)
      ? existing
      : crypto.randomBytes(32).toString('hex');

  const secure = isHttpsRequest(req);
  const attrs = [
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    secure ? 'Secure' : '',
    secure ? 'SameSite=None' : 'SameSite=Lax',
    secure ? 'Partitioned' : '',
    'Max-Age=86400',
  ].filter(Boolean);

  res.setHeader('Set-Cookie', attrs.join('; '));
  return token;
}

export function verifyCsrfAndOrigin(req: Request): { ok: boolean; error?: string } {
  // 1. Verify Origin matches Host / X-Forwarded-Host when Origin is present
  const origin = req.get('origin');
  const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== expectedHost) {
        return { ok: false, error: 'Cross-origin request rejected.' };
      }
    } catch {
      return { ok: false, error: 'Invalid request origin.' };
    }
  }

  // 2. Verify double-submit CSRF token from HttpOnly cookie + X-CSRF-Token header
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[CSRF_COOKIE_NAME] || '';
  const headerToken = (req.get('x-csrf-token') || '').trim();
  if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length) {
    return { ok: false, error: 'Missing or expired security token. Please refresh and try again.' };
  }

  const a = Buffer.from(cookieToken, 'utf8');
  const b = Buffer.from(headerToken, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Invalid security token. Please refresh and try again.' };
  }

  return { ok: true };
}

export function getClientKey(req: Request, email = ''): string {
  const ip = (req.get('x-forwarded-for') || req.ip || req.socket.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
  const normalizedEmail = email.trim().toLowerCase();
  return normalizedEmail ? `${ip}::${normalizedEmail}` : ip;
}

export function checkRateLimit(
  map: Map<string, RateBucket>,
  key: string,
  maxAttempts: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  const bucket = map.get(key) || { timestamps: [] };
  const kept = pruneBucket(bucket, windowMs, now);
  map.set(key, bucket);

  if (kept.length >= maxAttempts) {
    const oldest = kept[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec, remaining: 0 };
  }
  return { allowed: true, retryAfterSec: 0, remaining: maxAttempts - kept.length };
}

export function recordRateLimitHit(map: Map<string, RateBucket>, key: string): void {
  const bucket = map.get(key) || { timestamps: [] };
  bucket.timestamps.push(Date.now());
  map.set(key, bucket);
}

export function clearRateLimit(map: Map<string, RateBucket>, key: string): void {
  map.delete(key);
}

export { loginBuckets, actionBuckets };

export function validateEmailAddress(raw: unknown): { ok: boolean; email: string; error?: string } {
  if (typeof raw !== 'string') {
    return { ok: false, email: '', error: 'Please enter an email address.' };
  }
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    return { ok: false, email: '', error: 'Please enter a valid email address.' };
  }
  return { ok: true, email };
}

export function validateStrongPassword(raw: unknown): { ok: boolean; error?: string } {
  if (typeof raw !== 'string' || raw.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (raw.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (!/[a-z]/.test(raw)) {
    return { ok: false, error: 'Password must include at least one lowercase letter.' };
  }
  if (!/[A-Z]/.test(raw)) {
    return { ok: false, error: 'Password must include at least one uppercase letter.' };
  }
  if (!/[0-9]/.test(raw)) {
    return { ok: false, error: 'Password must include at least one number.' };
  }
  return { ok: true };
}

export function validateFullName(raw: unknown): { ok: boolean; fullName: string; error?: string } {
  if (typeof raw !== 'string') {
    return { ok: false, fullName: '', error: 'Please enter your full name.' };
  }
  const fullName = raw.trim().replace(/\s+/g, ' ');
  if (fullName.length < 2) {
    return { ok: false, fullName: '', error: 'Full name must be at least 2 characters.' };
  }
  if (fullName.length > 100) {
    return { ok: false, fullName: '', error: 'Full name must be 100 characters or fewer.' };
  }
  return { ok: true, fullName };
}
