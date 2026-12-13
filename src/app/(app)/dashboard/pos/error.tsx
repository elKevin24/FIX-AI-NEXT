'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function POSError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Punto de Venta"
      backHref="/dashboard/pos"
      backLabel="Volver a POS"
      error={error}
      reset={reset}
    />
  );
}
