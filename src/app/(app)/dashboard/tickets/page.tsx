import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { auth } from '@/auth';
import { Suspense } from 'react';
import { Prisma, TicketPriority, TicketStatus, type UserRole } from '@prisma/client';
import { isSuperAdmin } from '@/lib/authz';
import { hasPermission } from '@/lib/auth-utils';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';
import TicketSearchFilters from './TicketSearchFilters';
import { Button } from '@/components/ui';
import ExportButton from '@/components/ui/ExportButton';
import PageHeader from '@/components/PageHeader';
import styles from './tickets.module.css';
import TicketsClient from './TicketsClient';
import DeferredAnalyticsEvent from '@/components/analytics/DeferredAnalyticsEvent';

import PaginationControls from '@/components/ui/PaginationControls';

interface TicketsPageProps {
    searchParams: Promise<{
        search?: string;
        status?: string;
        priority?: string;
        assignedTo?: string;
        dateFrom?: string;
        dateTo?: string;
        deviceType?: string;
        page?: string;
    }>;
}

export const metadata = {
  title: 'Gestión de Tickets',
  description: 'Administra órdenes de servicio, asigna técnicos y da seguimiento al estado de reparaciones del taller.',
  openGraph: {
    title: 'Gestión de Tickets | FIX Workshop',
    description: 'Administra órdenes de servicio, asigna técnicos y da seguimiento al estado de reparaciones del taller.',
  },
};

export default async function TicketsPage({ searchParams }: TicketsPageProps) {
    const session = await auth();

    if (!session?.user?.id || !session?.user?.tenantId) {
        redirect('/login');
    }

    const params = await searchParams;
    const { search, status: rawStatus, priority: rawPriority, assignedTo, dateFrom, dateTo, deviceType, page } = params;
    const validStatuses = new Set<string>(Object.values(TicketStatus));
    const validPriorities = new Set<string>(Object.values(TicketPriority));
    const status = rawStatus && validStatuses.has(rawStatus) ? (rawStatus as TicketStatus) : undefined;
    const priority = rawPriority && validPriorities.has(rawPriority) ? (rawPriority as TicketPriority) : undefined;
    const startDate = dateFrom ? new Date(`${dateFrom}T00:00:00`) : undefined;
    const endDate = dateTo ? new Date(`${dateTo}T23:59:59.999`) : undefined;
    
    // Configuración de Paginación
    const currentPage = Number(page) || 1;
    const pageSize = 20;
    const offset = (currentPage - 1) * pageSize;

    // Super Admin: evaluación centralizada y segura
    const isSuperAdminUser = isSuperAdmin(session.user);
    const tenantId = session.user.tenantId;
    const canViewAllTickets =
        isSuperAdminUser || hasPermission(session.user.role as UserRole, 'canViewAllTickets');

    // Construir el where clause base para filtros estándar
    const where: Prisma.TicketWhereInput = {};
    if (!canViewAllTickets) {
        where.OR = [
            { assignedToId: session.user.id },
            { status: TicketStatus.OPEN, assignedToId: null },
        ];
    }
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assignedTo) where.assignedTo = { email: { contains: assignedTo, mode: 'insensitive' } };
    if (deviceType) where.deviceType = deviceType;
    if (startDate || endDate) where.createdAt = { ...(startDate ? { gte: startDate } : {}), ...(endDate ? { lte: endDate } : {}) };

    let tickets;
    let totalItems = 0;

    if (search && search.trim().length >= 2) {
        // BÚSQUEDA INTELIGENTE (Fuzzy Search con Trigramas)
        const executeFuzzySearch = async (db: ReturnType<typeof getTenantPrisma>) => {
            const countResult = await db.$queryRaw<any[]>`
                SELECT COUNT(*)::int as total
                FROM tickets t
                LEFT JOIN customers c ON t."customerId" = c.id
                LEFT JOIN users u ON t."assignedToId" = u.id
                WHERE 1=1
                  ${isSuperAdminUser ? Prisma.empty : Prisma.sql`AND t."tenantId" = ${tenantId}::uuid`}
                  ${canViewAllTickets ? Prisma.empty : Prisma.sql`AND (t."assignedToId" = ${session.user.id}::uuid OR (t.status = 'OPEN'::"TicketStatus" AND t."assignedToId" IS NULL))`}
                  ${status ? Prisma.sql`AND t.status = ${status}::"TicketStatus"` : Prisma.empty}
                  ${priority ? Prisma.sql`AND t.priority = ${priority}::"TicketPriority"` : Prisma.empty}
                  ${assignedTo ? Prisma.sql`AND (u.name ILIKE ${'%' + assignedTo + '%'} OR u.email ILIKE ${'%' + assignedTo + '%'})` : Prisma.empty}
                  ${deviceType ? Prisma.sql`AND t."deviceType" = ${deviceType}` : Prisma.empty}
                  ${startDate ? Prisma.sql`AND t."createdAt" >= ${startDate}` : Prisma.empty}
                  ${endDate ? Prisma.sql`AND t."createdAt" <= ${endDate}` : Prisma.empty}
                  AND (
                    t.title % ${search} OR 
                    t."ticketNumber" % ${search} OR 
                    c.name % ${search} OR
                    t.description % ${search} OR
                    t."serialNumber" ILIKE ${'%' + search + '%'}
                  )
            `;
            const total = countResult[0]?.total || 0;

            const rows = await db.$queryRaw<any[]>`
                SELECT t.*, 
                       c.name as "customerName", 
                       u.name as "assignedToName",
                       u.email as "assignedToEmail"
                FROM tickets t
                LEFT JOIN customers c ON t."customerId" = c.id
                LEFT JOIN users u ON t."assignedToId" = u.id
                WHERE 1=1
                  ${isSuperAdminUser ? Prisma.empty : Prisma.sql`AND t."tenantId" = ${tenantId}::uuid`}
                  ${canViewAllTickets ? Prisma.empty : Prisma.sql`AND (t."assignedToId" = ${session.user.id}::uuid OR (t.status = 'OPEN'::"TicketStatus" AND t."assignedToId" IS NULL))`}
                  ${status ? Prisma.sql`AND t.status = ${status}::"TicketStatus"` : Prisma.empty}
                  ${priority ? Prisma.sql`AND t.priority = ${priority}::"TicketPriority"` : Prisma.empty}
                  ${assignedTo ? Prisma.sql`AND (u.name ILIKE ${'%' + assignedTo + '%'} OR u.email ILIKE ${'%' + assignedTo + '%'})` : Prisma.empty}
                  ${deviceType ? Prisma.sql`AND t."deviceType" = ${deviceType}` : Prisma.empty}
                  ${startDate ? Prisma.sql`AND t."createdAt" >= ${startDate}` : Prisma.empty}
                  ${endDate ? Prisma.sql`AND t."createdAt" <= ${endDate}` : Prisma.empty}
                  AND (
                    t.title % ${search} OR 
                    t."ticketNumber" % ${search} OR 
                    c.name % ${search} OR
                    t.description % ${search} OR
                    t."serialNumber" ILIKE ${'%' + search + '%'}
                  )
                ORDER BY similarity(t.title, ${search}) DESC
                LIMIT ${pageSize} OFFSET ${offset};
            `;

            return { total, rows };
        };

        const fuzzyResult = isSuperAdminUser
            ? await runWithSystemContext(executeFuzzySearch)
            : await executeFuzzySearch(getTenantPrisma(tenantId!));

        totalItems = fuzzyResult.total;
        // Normalizar formato
        tickets = fuzzyResult.rows.map((t: any) => ({
            ...t,
            customer: { name: t.customerName },
            assignedTo: t.assignedToId ? { name: t.assignedToName, email: t.assignedToEmail } : null
        }));

    } else {
        // BÚSQUEDA ESTÁNDAR
        if (isSuperAdminUser) {
             const superResult = await runWithSystemContext(async (db) => {
                 const total = await db.ticket.count({ where });
                 const rows = await db.ticket.findMany({
                    where,
                    include: {
                        customer: true,
                        assignedTo: { select: SAFE_USER_SELECT },
                        tenant: { select: { id: true, name: true, slug: true } },
                    },
                    orderBy: { updatedAt: 'desc' },
                    take: pageSize,
                    skip: offset,
                 });
                 return { total, rows };
             });
             totalItems = superResult.total;
             tickets = superResult.rows;
        } else {
             const tenantPrisma = getTenantPrisma(tenantId!);
             totalItems = await tenantPrisma.ticket.count({ where });
             tickets = await tenantPrisma.ticket.findMany({
                where,
                include: {
                    customer: true,
                    assignedTo: { select: SAFE_USER_SELECT },
                    tenant: { select: { id: true, name: true, slug: true } },
                },
                orderBy: { updatedAt: 'desc' },
                take: pageSize,
                skip: offset,
            });
        }
    }

    const totalPages = Math.ceil(totalItems / pageSize);

    return (
        <div className={styles['container']}>
            <DeferredAnalyticsEvent event="ticket_created" />
            <PageHeader
                title="Tickets"
                subtitle="Gestiona las órdenes de servicio y su estado"
                superAdmin={isSuperAdminUser}
                actions={
                    <>
                        <ExportButton type="tickets" />
                        <Button as={Link} href="/dashboard/tickets/create" variant="primary">
                            + Nuevo Ticket
                        </Button>
                    </>
                }
            />

            <Suspense fallback={<div>Cargando filtros...</div>}>
                <TicketSearchFilters />
            </Suspense>

            <TicketsClient data={tickets as any} isSuperAdmin={isSuperAdminUser} />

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
