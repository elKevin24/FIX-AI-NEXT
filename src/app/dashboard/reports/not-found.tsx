import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function ReportsNotFound() {
  return (
    <SectionNotFound
      section="Reportes"
      backHref="/dashboard/reports"
      backLabel="Volver a Reportes"
    />
  );
}
