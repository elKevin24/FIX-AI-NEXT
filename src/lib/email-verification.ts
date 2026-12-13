import 'server-only';
import crypto from 'crypto';

/**
 * Tokens de verificación de email (#86) sin tabla nueva.
 *
 * Formato: `<payload base64url>.<firma HMAC-SHA256 base64url>`, donde el
 * payload es `{ userId, email, exp }` (exp en milisegundos epoch). La firma
 * usa AUTH_SECRET o NEXTAUTH_SECRET, igual que NextAuth, y se compara en
 * tiempo constante.
 */

export const EMAIL_VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export interface EmailVerificationPayload {
  userId: string;
  email: string;
  exp: number;
}

export type EmailVerificationFailureReason = 'invalid' | 'expired';

export type VerifyEmailVerificationResult =
  | { valid: true; payload: EmailVerificationPayload }
  | { valid: false; reason: EmailVerificationFailureReason };

function resolveSecret(): string | null {
  const secret =
    process.env['AUTH_SECRET']?.trim() || process.env['NEXTAUTH_SECRET']?.trim();
  return secret || null;
}

function requireSecret(): string {
  const secret = resolveSecret();
  if (!secret) {
    throw new Error(
      'AUTH_SECRET o NEXTAUTH_SECRET es requerida para firmar tokens de verificación de email'
    );
  }
  return secret;
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

function parsePayload(encodedPayload: string): EmailVerificationPayload | null {
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    );
    if (!parsed || typeof parsed !== 'object') return null;

    const { userId, email, exp } = parsed as Record<string, unknown>;
    if (typeof userId !== 'string' || userId.length === 0) return null;
    if (typeof email !== 'string' || email.length === 0) return null;
    if (typeof exp !== 'number' || !Number.isFinite(exp)) return null;

    return { userId, email, exp };
  } catch {
    return null;
  }
}

export function signEmailVerificationToken(
  userId: string,
  email: string,
  expiresInMs: number = EMAIL_VERIFICATION_TOKEN_TTL_MS
): string {
  const secret = requireSecret();
  const payload: EmailVerificationPayload = {
    userId,
    email,
    exp: Date.now() + expiresInMs,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export function verifyEmailVerificationToken(
  token: string
): VerifyEmailVerificationResult {
  const secret = resolveSecret();
  if (!secret) return { valid: false, reason: 'invalid' };
  if (typeof token !== 'string' || token.length === 0) {
    return { valid: false, reason: 'invalid' };
  }

  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'invalid' };

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return { valid: false, reason: 'invalid' };
  }

  const expectedSignature = signPayload(encodedPayload, secret);
  if (!timingSafeEqualStrings(providedSignature, expectedSignature)) {
    return { valid: false, reason: 'invalid' };
  }

  const payload = parsePayload(encodedPayload);
  if (!payload) return { valid: false, reason: 'invalid' };
  if (payload.exp <= Date.now()) return { valid: false, reason: 'expired' };

  return { valid: true, payload };
}
