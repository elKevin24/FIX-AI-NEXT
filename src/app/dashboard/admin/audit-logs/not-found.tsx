import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function AuditLogsNotFound() {
  return (
    <SectionNotFound
      section="Registros de Auditoría"
      backHref="/dashboard/admin/audit-logs"
      backLabel="Volver a Auditoría"
    />
  );
}
