'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function TicketsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Tickets"
      backHref="/dashboard/tickets"
      backLabel="Volver a Tickets"
      error={error}
      reset={reset}
    />
  );
}
