import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  EMAIL_VERIFICATION_TOKEN_TTL_MS,
  signEmailVerificationToken,
  verifyEmailVerificationToken,
} from './email-verification';

const originalAuthSecret = process.env['AUTH_SECRET'];
const originalNextAuthSecret = process.env['NEXTAUTH_SECRET'];

function restoreEnv(name: 'AUTH_SECRET' | 'NEXTAUTH_SECRET', value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

describe('email verification tokens (#86)', () => {
  beforeEach(() => {
    delete process.env['AUTH_SECRET'];
    delete process.env['NEXTAUTH_SECRET'];
  });

  afterEach(() => {
    restoreEnv('AUTH_SECRET', originalAuthSecret);
    restoreEnv('NEXTAUTH_SECRET', originalNextAuthSecret);
  });

  it('firma y verifica un token válido con el TTL por defecto de 24h', () => {
    process.env['AUTH_SECRET'] = 'test-auth-secret';

    const before = Date.now();
    const token = signEmailVerificationToken('user-1', 'admin@example.com');
    const result = verifyEmailVerificationToken(token);

    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.payload.userId).toBe('user-1');
    expect(result.payload.email).toBe('admin@example.com');
    expect(result.payload.exp).toBeGreaterThanOrEqual(
      before + EMAIL_VERIFICATION_TOKEN_TTL_MS
    );
    expect(token.split('.')).toHaveLength(2);
  });

  it('usa NEXTAUTH_SECRET cuando AUTH_SECRET no está definido', () => {
    process.env['NEXTAUTH_SECRET'] = 'nextauth-secret';

    const token = signEmailVerificationToken('user-2', 'tech@example.com');

    expect(verifyEmailVerificationToken(token)).toMatchObject({
      valid: true,
      payload: { userId: 'user-2', email: 'tech@example.com' },
    });
  });

  it('rechaza un payload manipulado aunque conserve la firma original', () => {
    process.env['AUTH_SECRET'] = 'test-auth-secret';
    const token = signEmailVerificationToken('user-1', 'admin@example.com');
    const [, signature] = token.split('.');

    const forgedPayload = Buffer.from(
      JSON.stringify({ userId: 'attacker', email: 'evil@example.com', exp: Date.now() + 60000 }),
      'utf8'
    ).toString('base64url');

    expect(verifyEmailVerificationToken(`${forgedPayload}.${signature}`)).toEqual({
      valid: false,
      reason: 'invalid',
    });
  });

  it('rechaza una firma manipulada', () => {
    process.env['AUTH_SECRET'] = 'test-auth-secret';
    const token = signEmailVerificationToken('user-1', 'admin@example.com');
    const [payload, signature] = token.split('.');
    if (!payload || !signature) throw new Error('Formato de token inesperado');
    const index = 10;
    const flipped = signature[index] === 'A' ? 'B' : 'A';
    const tampered = `${payload}.${signature.slice(0, index)}${flipped}${signature.slice(index + 1)}`;

    expect(verifyEmailVerificationToken(tampered)).toEqual({
      valid: false,
      reason: 'invalid',
    });
  });

  it('rechaza un token firmado con otro secreto', () => {
    process.env['AUTH_SECRET'] = 'first-secret';
    const token = signEmailVerificationToken('user-1', 'admin@example.com');
    process.env['AUTH_SECRET'] = 'second-secret';

    expect(verifyEmailVerificationToken(token)).toEqual({
      valid: false,
      reason: 'invalid',
    });
  });

  it('devuelve el error tipado "expired" para tokens vencidos', () => {
    process.env['AUTH_SECRET'] = 'test-auth-secret';
    const token = signEmailVerificationToken('user-1', 'admin@example.com', -1000);

    expect(verifyEmailVerificationToken(token)).toEqual({
      valid: false,
      reason: 'expired',
    });
  });

  it('lanza al firmar si no hay secreto configurado', () => {
    expect(() => signEmailVerificationToken('user-1', 'admin@example.com')).toThrow(
      /AUTH_SECRET|NEXTAUTH_SECRET/
    );
  });

  it('considera inválido el token si el secreto desapareció al verificar', () => {
    process.env['AUTH_SECRET'] = 'test-auth-secret';
    const token = signEmailVerificationToken('user-1', 'admin@example.com');
    delete process.env['AUTH_SECRET'];

    expect(verifyEmailVerificationToken(token)).toEqual({
      valid: false,
      reason: 'invalid',
    });
  });

  it.each(['', 'abc', 'a.b.c', 'abc.def', '....'])(
    'rechaza el token malformado %j',
    (token) => {
      process.env['AUTH_SECRET'] = 'test-auth-secret';
      expect(verifyEmailVerificationToken(token)).toEqual({
        valid: false,
        reason: 'invalid',
      });
    }
  );
});
