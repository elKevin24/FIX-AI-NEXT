import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function POSNotFound() {
  return (
    <SectionNotFound
      section="Punto de Venta"
      backHref="/dashboard/pos"
      backLabel="Volver a POS"
    />
  );
}
