import { describe, it, expect, afterEach } from 'vitest';
import { authConfig, resolveAuthSecret } from './auth.config';

describe('auth.config', () => {
  const originalAuthSecret = process.env['AUTH_SECRET'];
  const originalNextAuthSecret = process.env['NEXTAUTH_SECRET'];

  afterEach(() => {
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

  it('provides a non-empty signing secret even when AUTH_SECRET is unset', () => {
    delete process.env['AUTH_SECRET'];
    delete process.env['NEXTAUTH_SECRET'];

    const first = resolveAuthSecret();
    const second = resolveAuthSecret();

    expect(first).toBeTruthy();
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(second).toBe(first);
  });

  it('prefers AUTH_SECRET from environment when configured', () => {
    process.env['AUTH_SECRET'] = 'configured-test-secret';
    expect(resolveAuthSecret()).toBe('configured-test-secret');
  });
});
