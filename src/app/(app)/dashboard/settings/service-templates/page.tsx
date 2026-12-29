import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { getServiceTemplates } from '@/lib/actions/service-template-actions';
import Link from 'next/link';
import { Button } from '@/components/ui';
import { ServiceTemplateList } from './ServiceTemplateList';
import PageHeader from '@/components/PageHeader';
import styles from './service-templates.module.css';
import { hasPermission } from '@/lib/auth-utils';
import { serializeDecimal } from '@/lib/utils';
import type { UserRole } from '@prisma/client';

export const metadata = {
  title: 'Plantillas de Servicio',
  description: 'Administra plantillas de servicio predefinidas para agilizar la creación de tickets.',
  openGraph: {
    title: 'Plantillas de Servicio | FIX Workshop',
    description: 'Administra plantillas de servicio predefinidas para agilizar la creación de tickets.',
  },
};

export default async function ServiceTemplatesPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  // Verificar permisos
  if (!hasPermission(session.user.role as UserRole, 'canManageTemplates')) {
    return (
      <div className={styles['container']}>
        <div className={styles['errorCard']}>
          <h2 className={styles['errorTitle']}>Acceso Denegado</h2>
          <p className={styles['errorMessage']}>
            Solo los administradores pueden gestionar plantillas de servicio.
          </p>
          <Button as={Link} href="/dashboard" variant="primary">
            Volver al Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const templates = serializeDecimal(await getServiceTemplates());

  return (
    <div className={styles['container']}>
      <PageHeader
        title="Plantillas de Servicio"
        subtitle="Gestiona plantillas para agilizar la creación de tickets"
        actions={
          <>
            <Button as={Link} href="/dashboard/settings/service-templates/analytics" variant="secondary">
              📊 Analytics
            </Button>
            <Button as={Link} href="/dashboard/settings/service-templates/create" variant="primary">
              + Nueva Plantilla
            </Button>
          </>
        }
      />

      <ServiceTemplateList templates={templates} />
    </div>
  );
}