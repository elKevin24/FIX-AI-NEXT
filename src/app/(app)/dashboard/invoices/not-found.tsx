import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function InvoicesNotFound() {
  return (
    <SectionNotFound
      section="Facturación"
      backHref="/dashboard/invoices"
      backLabel="Volver a Facturas"
    />
  );
}
