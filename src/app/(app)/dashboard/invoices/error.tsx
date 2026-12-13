'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function InvoicesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Facturación"
      backHref="/dashboard/invoices"
      backLabel="Volver a Facturas"
      error={error}
      reset={reset}
    />
  );
}
