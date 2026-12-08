import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { InvoiceStatus } from '@prisma/client';
import type { UserRole } from '@prisma/client';
import { hasPermission } from '@/lib/auth-utils';
import { Card, CardBody, Button } from '@/components/ui';
import { getInvoices, getInvoicesPaginated, getInvoiceSummaryStats } from '@/lib/invoice-actions';
import InvoicesClient from './InvoicesClient';

export const metadata = {
  title: 'Facturación',
  description: 'Gestiona facturas, pagos y notas de crédito de tu taller electromecánico.',
  openGraph: {
    title: 'Facturación | FIX Workshop',
    description: 'Gestiona facturas, pagos y notas de crédito de tu taller electromecánico.',
  },
};

interface InvoicesPageProps {
  searchParams: Promise<{
    search?: string;
    status?: string;
    sort?: string;
    order?: string;
    page?: string;
  }>;
}

const VALID_INVOICE_STATUSES = new Set<string>(Object.values(InvoiceStatus));

export default async function InvoicesPage({ searchParams }: InvoicesPageProps) {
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

  const params = await searchParams;
  const statusParam = params.status && params.status !== 'all' && VALID_INVOICE_STATUSES.has(params.status)
    ? (params.status as InvoiceStatus)
    : undefined;
  const page = Number(params.page) || 1;
  const sortOrder = params.order === 'asc' ? 'asc' : 'desc';

  const [paginatedInvoices, summaryStats] = await Promise.all([
    getInvoicesPaginated({
      search: params.search?.trim() || undefined,
      status: statusParam,
      sortBy: params.sort || undefined,
      sortOrder,
      page,
      pageSize: 20,
    }),
    getInvoiceSummaryStats(),
  ]);

  return (
    <InvoicesClient
      invoices={paginatedInvoices.items}
      pagination={{
        currentPage: paginatedInvoices.currentPage,
        totalPages: paginatedInvoices.totalPages,
        hasNextPage: paginatedInvoices.hasNextPage,
        hasPrevPage: paginatedInvoices.hasPrevPage,
        totalItems: paginatedInvoices.totalItems,
      }}
      summaryStats={summaryStats}
    />
  );
}
