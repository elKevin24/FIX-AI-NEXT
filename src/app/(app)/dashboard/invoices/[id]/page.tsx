import { auth } from '@/auth';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { Card, CardBody, Button } from '@/components/ui';
import { getInvoiceById } from '@/lib/actions/invoice-actions';
import { getTenantSettingsForDocuments } from '@/lib/actions/tenant-settings-actions';
import InvoiceDetailClient from './InvoiceDetailClient';
import { serializeDecimal } from '@/lib/utils';

export const metadata = {
  title: 'Detalle de Factura',
  description: 'Consulta los detalles, ítems y estado de pago de una factura específica.',
  openGraph: {
    title: 'Detalle de Factura | FIX Workshop',
    description: 'Consulta los detalles, ítems y estado de pago de una factura específica.',
  },
};

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function InvoiceDetailPage({ params }: PageProps) {
  const session = await auth();
  const { id } = await params;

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
                No tienes permisos para ver detalles de facturas.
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

  const [invoice, tenantSettings] = await Promise.all([
    getInvoiceById(id),
    getTenantSettingsForDocuments(),
  ]);

  if (!invoice) {
    notFound();
  }

  return (
    <InvoiceDetailClient
      invoice={serializeDecimal(invoice)}
      tenantSettings={tenantSettings}
    />
  );
}
