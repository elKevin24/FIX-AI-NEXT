import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function NotificationsNotFound() {
  return (
    <SectionNotFound
      section="Notificaciones"
      backHref="/dashboard/notifications"
      backLabel="Volver a Notificaciones"
    />
  );
}
