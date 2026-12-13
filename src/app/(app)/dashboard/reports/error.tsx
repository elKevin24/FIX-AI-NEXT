'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function ReportsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Reportes"
      backHref="/dashboard/reports"
      backLabel="Volver a Reportes"
      error={error}
      reset={reset}
    />
  );
}
