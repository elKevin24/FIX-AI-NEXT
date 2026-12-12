/**
 * CSP con nonce por request (issue #122).
 *
 * La política estática de next.config.base.ts se mantiene como defensa en
 * profundidad (incluye frame-ancestors según ALLOW_EMBED_ORIGINS); esta
 * política añadida por el middleware exige nonce para scripts inline.
 * El navegador aplica la intersección de ambas políticas.
 */

export const CSP_NONCE_HEADER = 'x-nonce';

/** Genera un nonce criptográfico base64 apto para CSP. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] as number);
  }
  return btoa(binary).replace(/=+$/, '');
}

export function buildNonceCspHeader(nonce: string, isProduction: boolean): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    'https://va.vercel-scripts.com',
    ...(isProduction ? [] : ["'unsafe-eval'"]),
  ].join(' ');

  const connectSrc = [
    "'self'",
    'https://va.vercel-scripts.com',
    'https://*.sentry.io',
    'https://*.ingest.sentry.io',
    ...(isProduction ? [] : ['wss:', 'ws:']),
  ].join(' ');

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProduction ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
