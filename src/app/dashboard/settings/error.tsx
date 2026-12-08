'use client';

import { SectionError } from '@/components/ui/SectionFeedback';

export default function SettingsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SectionError
      section="Configuración"
      backHref="/dashboard/settings"
      backLabel="Volver a Configuración"
      error={error}
      reset={reset}
    />
  );
}
