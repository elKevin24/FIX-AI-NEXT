import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { Prisma } from '@prisma/client';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui';
import Link from 'next/link';
import ExportButton from '@/components/ui/ExportButton';
import PageHeader from '@/components/PageHeader';
import styles from './parts.module.css';
import PartsClient from './PartsClient';
import PartSearchFilters from './PartSearchFilters';

import PaginationControls from '@/components/ui/PaginationControls';

interface PartsPageProps {
    searchParams: Promise<{
        search?: string;
        lowStock?: string;
        category?: string;
        location?: string;
        page?: string;
    }>;
}

export const metadata = {
    title: 'Inventario de Repuestos',
    description: 'Control de repuestos, stock mínimo, categorías y valor de inventario.',
    openGraph: {
        title: 'Inventario | FIX Workshop',
        description: 'Control de repuestos, stock mínimo, categorías y valor de inventario.',
    },
};

export default async function PartsPage({ searchParams }: PartsPageProps) {
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    const params = await searchParams;
    const { search, lowStock, category, location, page } = params;
    const onlyLowStock = lowStock === 'true';
    const tenantId = session.user.tenantId;
    const db = getTenantPrisma(tenantId, session.user.id);

    // Configuración Paginación
    const currentPage = Number(page) || 1;
    const pageSize = 20;
    const offset = (currentPage - 1) * pageSize;

    let parts;
    let totalItems = 0;

    if (search && search.trim().length >= 2) {
        // 1. Conteo Búsqueda Difusa
        const countResult = await db.$queryRaw<any[]>`
            SELECT COUNT(*)::int as total
            FROM parts
            WHERE "tenantId" = ${tenantId}::uuid
              AND (
                name % ${search} OR 
                sku % ${search} OR
                category ILIKE ${'%' + search + '%'} 
              )
              ${category ? Prisma.sql`AND category ILIKE ${'%' + category + '%'}` : Prisma.empty}
              ${location ? Prisma.sql`AND location ILIKE ${'%' + location + '%'}` : Prisma.empty}
              ${onlyLowStock ? Prisma.sql`AND quantity <= "minStock"` : Prisma.empty}
        `;
        totalItems = countResult[0]?.total || 0;

        // 2. Datos Paginados
        parts = await db.$queryRaw<any[]>`
            SELECT *
            FROM parts
            WHERE "tenantId" = ${tenantId}::uuid
              AND (
                name % ${search} OR 
                sku % ${search} OR
                category ILIKE ${'%' + search + '%'} 
              )
              ${category ? Prisma.sql`AND category ILIKE ${'%' + category + '%'}` : Prisma.empty}
              ${location ? Prisma.sql`AND location ILIKE ${'%' + location + '%'}` : Prisma.empty}
              ${onlyLowStock ? Prisma.sql`AND quantity <= "minStock"` : Prisma.empty}
            ORDER BY similarity(name, ${search}) DESC
            LIMIT ${pageSize} OFFSET ${offset};
        `;
    } else {
        const where = {
            ...(category ? { category: { contains: category, mode: 'insensitive' as const } } : {}),
            ...(location ? { location: { contains: location, mode: 'insensitive' as const } } : {}),
        };
        if (onlyLowStock) {
            const lowStockParts = await db.$queryRaw<any[]>`
                SELECT * FROM parts WHERE "tenantId" = ${tenantId}::uuid
                ${category ? Prisma.sql`AND category ILIKE ${'%' + category + '%'}` : Prisma.empty}
                ${location ? Prisma.sql`AND location ILIKE ${'%' + location + '%'}` : Prisma.empty}
                AND quantity <= "minStock" ORDER BY "updatedAt" DESC LIMIT ${pageSize} OFFSET ${offset}`;
            const countResult = await db.$queryRaw<any[]>`
                SELECT COUNT(*)::int as total FROM parts WHERE "tenantId" = ${tenantId}::uuid
                ${category ? Prisma.sql`AND category ILIKE ${'%' + category + '%'}` : Prisma.empty}
                ${location ? Prisma.sql`AND location ILIKE ${'%' + location + '%'}` : Prisma.empty}
                AND quantity <= "minStock"`;
            parts = lowStockParts;
            totalItems = countResult[0]?.total || 0;
        } else {
            totalItems = await db.part.count({ where });
            parts = await db.part.findMany({ where, orderBy: { updatedAt: 'desc' }, take: pageSize, skip: offset });
        }
    }

    // Calcular estadísticas (SIEMPRE sobre el total global, no paginado)
    // Nota: Mantenemos la lógica de estadísticas sobre todo el inventario para que los widgets sean útiles
    // Para optimizar, podríamos cachear esto o hacerlo en una query separada ligera.
    const allPartsCount = await db.part.count(); 
    // Fallback optimizado para stock bajo y valor total usando queryRaw para velocidad
    const stats = await db.$queryRaw<any[]>`
        SELECT 
            COUNT(*) FILTER (WHERE quantity <= "minStock")::int as "lowStockCount",
            SUM(cost * quantity)::numeric as "totalValue"
        FROM parts
        WHERE "tenantId" = ${tenantId}::uuid
    `;
    
    const lowStockCount = stats[0]?.lowStockCount || 0;
    const totalValue = Number(stats[0]?.totalValue || 0);

    // Convert Prisma.Decimal to number for client component
    const serializedParts = parts.map((part: any) => ({
        ...part,
        cost: Number(part.cost),
        price: Number(part.price),
    }));

    const totalPages = Math.ceil(totalItems / pageSize);

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Inventario"
                subtitle={
                    <>
                        Gestiona repuestos y control de stock
                        {lowStockCount > 0 && (
                            <span className={styles['lowStockWarning']}>
                                ⚠️ Hay {lowStockCount} producto(s) con stock bajo
                            </span>
                        )}
                    </>
                }
                actions={
                    <>
                        <ExportButton type="parts" />
                        <Button as={Link} href="/dashboard/parts/purchase-orders" variant="outline">
                            Órdenes de Compra
                        </Button>
                        <Button as={Link} href="/dashboard/parts/create" variant="primary">
                            + Nuevo Repuesto
                        </Button>
                    </>
                }
            />

            <div className={styles['statsGrid']}>
                <div className={styles['statCard']}>
                    <span className={styles['statLabel']}>Total Items</span>
                    <p className={styles['statValue']}>{allPartsCount}</p>
                </div>
                <div className={`${styles['statCard']} ${lowStockCount > 0 ? styles['lowStock'] : ''}`}>
                    <span className={styles['statLabel']}>Stock Bajo</span>
                    <p className={styles['statValue']}>{lowStockCount}</p>
                </div>
                <div className={styles['statCard']}>
                    <span className={styles['statLabel']}>Valor Inventario (Costo)</span>
                    <p className={styles['statValue']}>{formatCurrency(totalValue)}</p>
                </div>
            </div>

            <PartSearchFilters />

            <PartsClient data={serializedParts} />

            <PaginationControls
                currentPage={currentPage}
                totalPages={totalPages}
                hasNextPage={currentPage < totalPages}
                hasPrevPage={currentPage > 1}
                totalItems={totalItems}
            />
        </div>
    );
}
