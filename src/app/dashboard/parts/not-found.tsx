import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function PartsNotFound() {
  return (
    <SectionNotFound
      section="Inventario"
      backHref="/dashboard/parts"
      backLabel="Volver a Repuestos"
    />
  );
}
