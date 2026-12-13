import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function DashboardNotFound() {
  return (
    <SectionNotFound
      section="el Panel"
      backHref="/dashboard"
      backLabel="Volver al Panel"
    />
  );
}
