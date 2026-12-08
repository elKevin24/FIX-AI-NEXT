'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function CustomersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Clientes"
      backHref="/dashboard/customers"
      backLabel="Volver a Clientes"
      error={error}
      reset={reset}
    />
  );
}
