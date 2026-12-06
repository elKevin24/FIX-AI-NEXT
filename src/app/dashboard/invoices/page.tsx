import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { InvoiceStatus } from '@prisma/client';
import { getInvoicesPaginated, getInvoiceSummaryStats } from '@/lib/invoice-actions';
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
