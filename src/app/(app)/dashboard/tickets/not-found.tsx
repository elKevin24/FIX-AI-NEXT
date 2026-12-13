import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function TicketsNotFound() {
  return (
    <SectionNotFound
      section="Tickets"
      backHref="/dashboard/tickets"
      backLabel="Volver a Tickets"
    />
  );
}
