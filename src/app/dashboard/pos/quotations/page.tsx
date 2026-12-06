import { QuotationStatus } from '@prisma/client';
import { getQuotationsPaginated, getQuotationStats, markExpiredQuotations } from '@/lib/quotation-actions';
import { getPartsForPOS, getCustomersForPOS } from '@/lib/pos-actions';
import { getTenantSettings } from '@/lib/tenant-settings-actions';
import { QuotationsClient } from './QuotationsClient';

export const metadata = {
  title: 'Cotizaciones',
  description: 'Crea y da seguimiento a cotizaciones de venta para tus clientes.',
};

export const dynamic = 'force-dynamic';

interface QuotationsPageProps {
    searchParams: Promise<{
        search?: string;
        status?: string;
        sort?: string;
        order?: string;
        page?: string;
    }>;
}

const VALID_QUOTATION_STATUSES = new Set<string>(Object.values(QuotationStatus));

export default async function QuotationsPage({ searchParams }: QuotationsPageProps) {
    // Mark expired quotations on page load (ignore viewer permission error)
    await markExpiredQuotations().catch(() => undefined);

    const params = await searchParams;
    const statusParam = params.status && VALID_QUOTATION_STATUSES.has(params.status)
        ? (params.status as QuotationStatus)
        : undefined;
    const page = Number(params.page) || 1;
    const sortOrder = params.order === 'asc' ? 'asc' : 'desc';

    const [paginatedQuotations, stats, parts, customers, settings] = await Promise.all([
        getQuotationsPaginated({
            search: params.search?.trim() || undefined,
            status: statusParam,
            sortBy: params.sort || undefined,
            sortOrder,
            page,
            pageSize: 20,
        }),
        getQuotationStats(),
        getPartsForPOS(),
        getCustomersForPOS(),
        getTenantSettings(),
    ]);

    return (
        <QuotationsClient
            initialQuotations={paginatedQuotations.items}
            pagination={{
                currentPage: paginatedQuotations.currentPage,
                totalPages: paginatedQuotations.totalPages,
                hasNextPage: paginatedQuotations.hasNextPage,
                hasPrevPage: paginatedQuotations.hasPrevPage,
                totalItems: paginatedQuotations.totalItems,
            }}
            stats={stats}
            parts={parts}
            customers={customers}
            taxRate={settings?.taxRate ? Number(settings.taxRate) : 12}
        />
    );
}
