import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { Card, CardBody, Button } from '@/components/ui';
import { getInvoices } from '@/lib/invoice-actions';
import InvoicesClient from './InvoicesClient';

export const metadata = {
  title: 'Facturación',
  description: 'Gestiona facturas, pagos y notas de crédito de tu taller electromecánico.',
  openGraph: {
    title: 'Facturación | FIX Workshop',
    description: 'Gestiona facturas, pagos y notas de crédito de tu taller electromecánico.',
  },
};

export default async function InvoicesPage() {
  const session = await auth();

  if (!session?.user?.tenantId) {
    redirect('/login');
  }

  const role = session.user.role as UserRole;
  const canAccessInvoices =
    hasPermission(role, 'canGenerateInvoices') ||
    hasPermission(role, 'canRegisterPayments') ||
    hasPermission(role, 'canCancelInvoices');

  if (!canAccessInvoices) {
    return (
      <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
        <Card>
          <CardBody>
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                Acceso denegado
              </h1>
              <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                No tienes permisos para acceder a facturación.
              </p>
              <Button as={Link} href="/dashboard" variant="primary" size="sm">
                Volver al Dashboard
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    );
  }

  // Cargar facturas iniciales (últimos 30 días o todas)
  const initialInvoices = await getInvoices();

  return <InvoicesClient initialInvoices={initialInvoices as any[]} />;
}
