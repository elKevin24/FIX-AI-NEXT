import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function SettingsNotFound() {
  return (
    <SectionNotFound
      section="Configuración"
      backHref="/dashboard/settings"
      backLabel="Volver a Configuración"
    />
  );
}
