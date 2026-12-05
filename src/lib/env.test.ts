// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { validateEnv } from './env';

describe('validateEnv (Zod startup env validation)', () => {
  it('accepts valid development defaults', () => {
    const env = validateEnv({ NODE_ENV: 'development' });
    expect(env.NODE_ENV).toBe('development');
  });

  it('allows production build phase without runtime secrets', () => {
    const env = validateEnv({
      NODE_ENV: 'production',
      NEXT_PHASE: 'phase-production-build',
    });
    expect(env.NODE_ENV).toBe('production');
  });

  it('rejects production runtime without DATABASE_URL or AUTH_SECRET', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL/
    );
  });

  it('rejects malformed NEXT_PUBLIC_APP_URL', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        NEXT_PUBLIC_APP_URL: 'not-a-valid-url',
      })
    ).toThrow(/NEXT_PUBLIC_APP_URL/);
  });

  it('accepts full valid production runtime configuration', () => {
    const env = validateEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      AUTH_SECRET: 'super-secret-value-123456',
      NEXT_PUBLIC_APP_URL: 'https://fix-ai-next.vercel.app',
    });
    expect(env.NEXT_PUBLIC_APP_URL).toBe('https://fix-ai-next.vercel.app');
  });
});
