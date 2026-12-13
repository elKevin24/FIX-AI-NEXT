import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function PurchaseOrdersNotFound() {
  return (
    <SectionNotFound
      section="Órdenes de Compra"
      backHref="/dashboard/parts/purchase-orders"
      backLabel="Volver a Órdenes de Compra"
    />
  );
}
