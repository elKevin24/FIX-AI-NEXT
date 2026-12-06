import { describe, it, expect, afterEach, vi } from 'vitest';
import { authConfig, resolveAuthSecret } from './auth.config';

describe('auth.config', () => {
  const originalAuthSecret = process.env['AUTH_SECRET'];
  const originalNextAuthSecret = process.env['NEXTAUTH_SECRET'];
  const originalNextPhase = process.env['NEXT_PHASE'];

  afterEach(() => {
    vi.unstubAllEnvs();

    if (originalAuthSecret === undefined) {
      delete process.env['AUTH_SECRET'];
    } else {
      process.env['AUTH_SECRET'] = originalAuthSecret;
    }

    if (originalNextAuthSecret === undefined) {
      delete process.env['NEXTAUTH_SECRET'];
    } else {
      process.env['NEXTAUTH_SECRET'] = originalNextAuthSecret;
    }

    if (originalNextPhase === undefined) {
      delete process.env['NEXT_PHASE'];
    } else {
      process.env['NEXT_PHASE'] = originalNextPhase;
    }
  });

  it('defines custom signIn page', () => {
    expect(authConfig.pages?.signIn).toBe('/login');
  });

  it('configures sessionToken cookie options', () => {
    expect(authConfig.cookies?.sessionToken?.options).toEqual(
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      })
    );
  });

  it('provides a non-empty ephemeral fallback secret in test/development when secrets are unset', () => {
    delete process.env['AUTH_SECRET'];
    delete process.env['NEXTAUTH_SECRET'];
    delete process.env['NEXT_PHASE'];

    vi.stubEnv('NODE_ENV', 'test');
    const first = resolveAuthSecret();
    const second = resolveAuthSecret();

    expect(first).toBeTruthy();
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(second).toBe(first);

    vi.stubEnv('NODE_ENV', 'development');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(resolveAuthSecret()).toBe(first);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('prefers AUTH_SECRET over NEXTAUTH_SECRET when configured and trims whitespace', () => {
    process.env['AUTH_SECRET'] = '  configured-test-secret  ';
    process.env['NEXTAUTH_SECRET'] = 'secondary-test-secret';
    expect(resolveAuthSecret()).toBe('configured-test-secret');

    process.env['AUTH_SECRET'] = '   ';
    expect(resolveAuthSecret()).toBe('secondary-test-secret');
  });

  it('throws in production runtime when AUTH_SECRET and NEXTAUTH_SECRET are missing or whitespace-only', () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env['NEXT_PHASE'];
    delete process.env['AUTH_SECRET'];
    delete process.env['NEXTAUTH_SECRET'];

    expect(() => resolveAuthSecret()).toThrow(/AUTH_SECRET|NEXTAUTH_SECRET/i);

    process.env['AUTH_SECRET'] = '   ';
    process.env['NEXTAUTH_SECRET'] = '\t\n ';
    expect(() => resolveAuthSecret()).toThrow(/AUTH_SECRET|NEXTAUTH_SECRET/i);
  });

  it('returns configured secret in production runtime when AUTH_SECRET or NEXTAUTH_SECRET is set', () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env['NEXT_PHASE'];
    delete process.env['AUTH_SECRET'];
    process.env['NEXTAUTH_SECRET'] = 'prod-nextauth-secret';

    expect(resolveAuthSecret()).toBe('prod-nextauth-secret');

    process.env['AUTH_SECRET'] = 'prod-auth-secret';
    expect(resolveAuthSecret()).toBe('prod-auth-secret');
  });

  it('allows ephemeral fallback during Next.js production build phase when secrets are unset', () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env['NEXT_PHASE'] = 'phase-production-build';
    delete process.env['AUTH_SECRET'];
    delete process.env['NEXTAUTH_SECRET'];

    const secret = resolveAuthSecret();
    expect(secret).toBeTruthy();
    expect(secret.length).toBeGreaterThanOrEqual(32);
  });
});
