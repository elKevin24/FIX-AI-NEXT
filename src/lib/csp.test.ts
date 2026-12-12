import { describe, it, expect } from 'vitest';
import { buildNonceCspHeader, generateNonce } from './csp';

describe('CSP con nonce (#122)', () => {
  it('genera nonces base64 no vacíos y distintos', () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]+$/);
    expect(a.length).toBeGreaterThanOrEqual(16);
    expect(a).not.toBe(b);
  });

  it('incluye el nonce y strict-dynamic en script-src en producción', () => {
    const csp = buildNonceCspHeader('abc123', true);
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("'unsafe-inline' https://va.vercel-scripts.com");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('restringe connect-src a la allowlist (sin https: genérico)', () => {
    const csp = buildNonceCspHeader('n', true);
    expect(csp).toContain(
      "connect-src 'self' https://va.vercel-scripts.com https://*.sentry.io https://*.ingest.sentry.io"
    );
    expect(csp).not.toMatch(/connect-src[^;]*https:(\s|;|$)/);
  });

  it('en desarrollo permite unsafe-eval y websockets', () => {
    const csp = buildNonceCspHeader('n', false);
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain('wss:');
    expect(csp).not.toContain('upgrade-insecure-requests');
  });
});
