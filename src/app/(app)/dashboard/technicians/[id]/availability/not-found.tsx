import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function TechnicianAvailabilityNotFound() {
  return (
    <SectionNotFound
      section="Disponibilidad de Técnicos"
      backHref="/dashboard/technicians/workload"
      backLabel="Volver a Técnicos"
    />
  );
}
