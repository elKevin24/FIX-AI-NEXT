'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          fontFamily: 'var(--font-family-base, system-ui, -apple-system, sans-serif)',
          background: 'var(--color-bg-primary)',
          color: 'var(--color-text-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          padding: '2rem',
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: '28rem' }}>
          <h1
            style={{
              fontFamily: 'var(--font-family-display, system-ui, sans-serif)',
              fontSize: '1.5rem',
              marginBottom: '0.75rem',
            }}
          >
            Error crítico en la aplicación
          </h1>
          <p style={{ color: 'var(--color-text-secondary)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
            Ocurrió un fallo inesperado. Nuestro equipo técnico ya fue notificado.
            {error?.digest ? ` (Ref: ${error.digest})` : ''}
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              padding: '0.65rem 1.25rem',
              borderRadius: 'var(--radius-base)',
              border: 'none',
              background: 'var(--color-primary-600)',
              color: 'var(--color-on-primary)',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Recargar aplicación
          </button>
        </div>
      </body>
    </html>
  );
}
