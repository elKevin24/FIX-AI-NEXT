'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { Button } from '@/components/ui/Button';

export default function DashboardError({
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
        minHeight: '55vh',
        padding: '2rem',
        textAlign: 'center',
        gap: '1rem',
      }}
    >
      <h2 style={{ fontSize: '1.375rem', color: 'var(--color-text-primary)' }}>
        No pudimos cargar esta vista del panel
      </h2>
      <p style={{ color: 'var(--color-text-secondary)', maxWidth: '32rem' }}>
        Ocurrió un error al procesar esta sección. Puedes reintentar o volver al resumen principal.
        {error?.digest ? ` Referencia: ${error.digest}` : ''}
      </p>
      <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
        <Button onClick={() => reset()} variant="primary" size="base">
          Reintentar
        </Button>
        <Button as={Link} href="/dashboard" variant="secondary" size="base">
          Ir al Dashboard
        </Button>
      </div>
    </div>
  );
}
