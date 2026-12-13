'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { Button } from '@/components/ui/Button';

export default function Error({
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
    <div
      role="alert"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        padding: '2rem',
        textAlign: 'center',
        gap: '1rem',
      }}
    >
      <h2 style={{ fontSize: '1.5rem', color: 'var(--color-text-primary)' }}>
        Algo salió mal
      </h2>
      <p style={{ color: 'var(--color-text-secondary)', maxWidth: '32rem' }}>
        Ocurrió un error inesperado al mostrar esta sección.
        {error?.digest ? ` Código de referencia: ${error.digest}` : ''}
      </p>
      <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
        <Button
          onClick={() => reset()}
          variant="primary"
          size="base"
        >
          Intentar de nuevo
        </Button>
        <Button
          as={Link}
          href="/dashboard"
          variant="secondary"
          size="base"
        >
          Ir al inicio
        </Button>
      </div>
    </div>
  );
}
