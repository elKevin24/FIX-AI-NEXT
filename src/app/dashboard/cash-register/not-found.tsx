import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function CashRegisterNotFound() {
  return (
    <SectionNotFound
      section="Caja Registradora"
      backHref="/dashboard/cash-register"
      backLabel="Volver a Caja"
    />
  );
}
