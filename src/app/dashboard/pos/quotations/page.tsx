import { QuotationStatus } from '@prisma/client';
import { getQuotationsPaginated, getQuotationStats, markExpiredQuotations } from '@/lib/quotation-actions';import { redirect } from 'next/navigation';
import Link from 'next/link';
import { UserRole } from '@prisma/client';
import { auth } from '@/auth';
import { hasPermission } from '@/lib/auth-utils';
import { Card, CardBody, Button } from '@/components/ui';
import { getQuotations, getQuotationStats, markExpiredQuotations } from '@/lib/quotation-actions';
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
}export default async function QuotationsPage() {
    const session = await auth();
    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    const role = session.user.role as UserRole;
    if (!hasPermission(role, 'canManageQuotations') && !hasPermission(role, 'canConvertQuotationToSale')) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para gestionar cotizaciones.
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

    // Mark expired quotations on page load only for authorized roles
    if (hasPermission(role, 'canManageQuotations')) {
        await markExpiredQuotations();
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
