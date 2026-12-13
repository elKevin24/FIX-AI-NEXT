import { SectionNotFound } from '@/components/ui/SectionFeedback';

export default function UsersNotFound() {
  return (
    <SectionNotFound
      section="Usuarios"
      backHref="/dashboard/users"
      backLabel="Volver a Usuarios"
    />
  );
}
