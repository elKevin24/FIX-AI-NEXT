'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function UsersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Usuarios"
      backHref="/dashboard/users"
      backLabel="Volver a Usuarios"
      error={error}
      reset={reset}
    />
  );
}
