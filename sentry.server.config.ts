import * as Sentry from '@sentry/nextjs';

const SENSITIVE_KEYS = /password|token|secret|authorization|cookie|api[-_]?key/i;

function scrubRecord(obj: unknown): unknown {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(scrubRecord);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEYS.test(key) ? '[REDACTED]' : scrubRecord(value);
  }
  return out;
}

const dsn = process.env['SENTRY_DSN'] || process.env['NEXT_PUBLIC_SENTRY_DSN'];

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env['VERCEL_ENV'] || process.env.NODE_ENV,
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    beforeSend(event) {
      if (event.request?.headers) {
        event.request.headers = scrubRecord(event.request.headers) as Record<string, string>;
      }
      if (event.request?.data) {
        event.request.data = scrubRecord(event.request.data);
      }
      if (event.extra) {
        event.extra = scrubRecord(event.extra) as Record<string, unknown>;
      }
      return event;
    },
  });
}
