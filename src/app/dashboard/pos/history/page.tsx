import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { POSSaleStatus } from '@prisma/client';
import type { UserRole } from '@prisma/client';
import { hasPermission } from '@/lib/auth-utils';
import { Card, CardBody, Button } from '@/components/ui';
import { getPOSSales, getPOSSalesPaginated, getPOSSalesStats } from '@/lib/pos-actions';
import SalesHistoryClient from './SalesHistoryClient';

export const metadata = {
  title: 'Historial de Ventas',
  description: 'Consulta el historial completo de ventas de mostrador del taller.',
};

interface SalesHistoryPageProps {
    searchParams: Promise<{
        search?: string;
        status?: string;
        sort?: string;
        order?: string;
        page?: string;
    }>;
}

const VALID_SALE_STATUSES = new Set<string>(Object.values(POSSaleStatus));

export default async function SalesHistoryPage({ searchParams }: SalesHistoryPageProps) {
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    const role = session.user.role as UserRole;
    if (!hasPermission(role, 'canCreatePOSSale') && !hasPermission(role, 'canVoidPOSSale')) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para ver el historial de ventas POS.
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
    const statusParam = params.status && VALID_SALE_STATUSES.has(params.status)
        ? (params.status as POSSaleStatus)
        : undefined;
    const page = Number(params.page) || 1;
    const sortOrder = params.order === 'asc' ? 'asc' : 'desc';

    const [paginatedSales, stats] = await Promise.all([
        getPOSSalesPaginated({
            search: params.search?.trim() || undefined,
            status: statusParam,
            sortBy: params.sort || undefined,
            sortOrder,
            page,
            pageSize: 20,
        }),
        getPOSSalesStats(),
    ]);

    return (
        <SalesHistoryClient
            sales={paginatedSales.items}
            pagination={{
                currentPage: paginatedSales.currentPage,
                totalPages: paginatedSales.totalPages,
                hasNextPage: paginatedSales.hasNextPage,
                hasPrevPage: paginatedSales.hasPrevPage,
                totalItems: paginatedSales.totalItems,
            }}
            stats={stats}
        />
    );
}
