import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function CustomersNotFound() {
  return (
    <SectionNotFound
      section="Clientes"
      backHref="/dashboard/customers"
      backLabel="Volver a Clientes"
    />
  );
}
