'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { AlertTriangle, FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import styles from './SectionFeedback.module.css';

interface SectionErrorProps {
  section: string;
  backHref: string;
  backLabel: string;
  error: Error & { digest?: string };
  reset: () => void;
}

export function SectionError({
  section,
  backHref,
  backLabel,
  error,
  reset,
}: SectionErrorProps) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div role="alert" className={styles['container']}>
      <AlertTriangle size={40} aria-hidden="true" className={styles['errorIcon']} />
      <h1 className={styles['title']}>Error al cargar {section}</h1>
      <p className={styles['description']}>
        Ocurrió un problema inesperado al cargar esta sección. Puedes reintentar o volver al inicio del módulo.
        {error?.digest ? ` Referencia: ${error.digest}` : ''}
      </p>
      <div className={styles['actions']}>
        <Button type="button" onClick={() => reset()} variant="primary" size="base">
          Reintentar
        </Button>
        <Button as={Link} href={backHref} variant="secondary" size="base">
          {backLabel}
        </Button>
      </div>
    </div>
  );
}

interface SectionNotFoundProps {
  section: string;
  backHref: string;
  backLabel: string;
}

export function SectionNotFound({
  section,
  backHref,
  backLabel,
}: SectionNotFoundProps) {
  return (
    <div className={styles['container']}>
      <FileQuestion size={40} aria-hidden="true" className={styles['icon']} />
      <h1 className={styles['title']}>Registro no encontrado en {section}</h1>
      <p className={styles['description']}>
        El recurso que buscas no existe, fue eliminado o no pertenece a tu taller actual.
      </p>
      <div className={styles['actions']}>
        <Button as={Link} href={backHref} variant="primary" size="base">
          {backLabel}
        </Button>
        <Button as={Link} href="/dashboard" variant="secondary" size="base">
          Ir al Dashboard
        </Button>
      </div>
    </div>
  );
}
