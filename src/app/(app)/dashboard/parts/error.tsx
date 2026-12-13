'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function PartsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Inventario"
      backHref="/dashboard/parts"
      backLabel="Volver a Repuestos"
      error={error}
      reset={reset}
    />
  );
}
