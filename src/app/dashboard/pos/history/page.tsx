import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { POSSaleStatus } from '@prisma/client';
import { getPOSSalesPaginated, getPOSSalesStats } from '@/lib/pos-actions';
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

    if (!session?.user) {
        redirect('/login');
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
