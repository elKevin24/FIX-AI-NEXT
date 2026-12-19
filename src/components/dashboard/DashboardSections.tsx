import { getTenantPrisma } from '@/lib/tenant-prisma';
import { getFinancialStats } from '@/lib/actions/invoice-actions';
import { getPOSSalesStats } from '@/lib/actions/pos-actions';
import { StatCard } from '@/components/dashboard/StatCard';
import UrgentTicketsWidget from '@/components/dashboard/UrgentTicketsWidget';
import RecentTicketsTable from '@/components/dashboard/RecentTicketsTable';
import {
    TicketsByStatusChartLazy as TicketsByStatusChart,
    TechnicianMetricsLazy as TechnicianMetrics,
} from '@/components/dashboard/DashboardChartsLazy';
import { formatCurrency } from '@/lib/utils';
import {
    BarChart3,
    Clock,
    CheckCircle2,
    Users,
    CircleDollarSign,
    FileText,
    ShoppingCart,
    Wrench,
} from 'lucide-react';
import styles from '@/app/(app)/dashboard/page.module.css';

enum TicketPriority {
    LOW = 'LOW',
    MEDIUM = 'MEDIUM',
    HIGH = 'HIGH',
    URGENT = 'URGENT',
}

enum TicketStatus {
    OPEN = 'OPEN',
    WAITING_APPROVAL = 'WAITING_APPROVAL',
    IN_PROGRESS = 'IN_PROGRESS',
    WAITING_FOR_PARTS = 'WAITING_FOR_PARTS',
    RESOLVED = 'RESOLVED',
    CLOSED = 'CLOSED',
    CANCELLED = 'CANCELLED',
    REJECTED = 'REJECTED',
    DELETED = 'DELETED',
}

interface SectionProps {
    tenantId: string;
    userId: string;
}

export async function DashboardStatsSection({ tenantId, userId }: SectionProps) {
    const tenantPrisma = getTenantPrisma(tenantId, userId);

    const [
        activeTickets,
        pendingParts,
        completedToday,
        totalCustomers,
        financialStats,
        posStats,
    ] = await Promise.all([
        tenantPrisma.ticket.count({
            where: {
                tenantId,
                status: { in: [TicketStatus.OPEN, TicketStatus.WAITING_APPROVAL, TicketStatus.IN_PROGRESS] },
            },
        }),
        tenantPrisma.ticket.count({
            where: {
                tenantId,
                status: TicketStatus.WAITING_FOR_PARTS,
            },
        }),
        tenantPrisma.ticket.count({
            where: {
                tenantId,
                status: TicketStatus.RESOLVED,
                updatedAt: {
                    gte: new Date(new Date().setHours(0, 0, 0, 0)),
                },
            },
        }),
        tenantPrisma.customer.count({
            where: { tenantId },
        }),
        getFinancialStats(),
        getPOSSalesStats(),
    ]);

    const totalIncome = (financialStats?.totalPaid || 0) + (posStats?.totalSales || 0);
    const pendingCollection = financialStats?.totalPending || 0;

    return (
        <>
            <div className={styles['statsGrid']}>
                <StatCard
                    title="Tickets Activos"
                    value={activeTickets}
                    label="Abiertos + En Progreso"
                    icon={<BarChart3 size={20} />}
                />
                <StatCard
                    title="Esperando Repuestos"
                    value={pendingParts}
                    label="Inventario pendiente"
                    icon={<Clock size={20} />}
                />
                <StatCard
                    title="Completados Hoy"
                    value={completedToday}
                    label="Tickets resueltos"
                    icon={<CheckCircle2 size={20} />}
                />
                <StatCard
                    title="Total Clientes"
                    value={totalCustomers}
                    label="En base de datos"
                    icon={<Users size={20} />}
                />
            </div>

            <div className={styles['statsGrid']}>
                <StatCard
                    title="Ingresos Totales"
                    value={formatCurrency(totalIncome)}
                    label="Facturación + POS"
                    icon={<CircleDollarSign size={20} />}
                />
                <StatCard
                    title="Cuentas por Cobrar"
                    value={formatCurrency(pendingCollection)}
                    label="Facturas pendientes"
                    icon={<FileText size={20} />}
                />
                <StatCard
                    title="Ventas POS"
                    value={posStats?.salesCount || 0}
                    label="Ventas directas"
                    icon={<ShoppingCart size={20} />}
                />
                <StatCard
                    title="Mano de Obra"
                    value={formatCurrency(financialStats?.totalLaborIncome || 0)}
                    label="Ingresos por servicio"
                    icon={<Wrench size={20} />}
                />
            </div>
        </>
    );
}

export async function DashboardChartsSection({ tenantId, userId }: SectionProps) {
    const tenantPrisma = getTenantPrisma(tenantId, userId);

    const [ticketsByStatus, urgentTickets] = await Promise.all([
        tenantPrisma.ticket.groupBy({
            by: ['status'],
            where: { tenantId },
            _count: { id: true },
        }),
        tenantPrisma.ticket.findMany({
            where: {
                priority: { in: [TicketPriority.HIGH, TicketPriority.URGENT] },
                status: {
                    notIn: [
                        TicketStatus.RESOLVED,
                        TicketStatus.CLOSED,
                        TicketStatus.CANCELLED,
                        TicketStatus.REJECTED,
                        TicketStatus.DELETED,
                    ],
                },
            },
            include: {
                customer: { select: { name: true } },
            },
            orderBy: [
                { priority: 'desc' },
                { createdAt: 'asc' },
            ],
            take: 10,
        }),
    ]);

    const statusChartData = ticketsByStatus.map((item: { status: string; _count: { id: number } }) => ({
        status: item.status,
        count: item._count.id,
    }));

    return (
        <div className={styles['chartsGrid']}>
            <div className={styles['chartCard']}>
                <h2 className={styles['chartTitle']}>Tickets por Estado</h2>
                <TicketsByStatusChart data={statusChartData} />
            </div>

            <div className={styles['chartCard']}>
                <h2 className={styles['chartTitle']}>
                    Tickets Urgentes
                    {urgentTickets.length > 0 && (
                        <span className={styles['urgentBadge']}>{urgentTickets.length}</span>
                    )}
                </h2>
                <UrgentTicketsWidget tickets={urgentTickets} />
            </div>
        </div>
    );
}

export async function DashboardTechnicianSection({ tenantId, userId }: SectionProps) {
    const tenantPrisma = getTenantPrisma(tenantId, userId);

    const technicianStats = await tenantPrisma.user.findMany({
        where: {
            role: { in: ['TECHNICIAN', 'ADMIN'] },
        },
        select: {
            id: true,
            name: true,
            email: true,
            assignedTickets: {
                select: {
                    id: true,
                    status: true,
                    createdAt: true,
                    updatedAt: true,
                },
            },
        },
    });

    const technicianMetrics = technicianStats.map((tech: {
        name: string | null;
        email: string;
        assignedTickets: Array<{
            id: string;
            status: string;
            createdAt: Date;
            updatedAt: Date;
        }>;
    }) => {
        const completed = tech.assignedTickets.filter((t) =>
            t.status === TicketStatus.RESOLVED || t.status === TicketStatus.CLOSED
        ).length;

        const inProgress = tech.assignedTickets.filter((t) =>
            t.status === TicketStatus.OPEN ||
            t.status === TicketStatus.WAITING_APPROVAL ||
            t.status === TicketStatus.IN_PROGRESS ||
            t.status === TicketStatus.WAITING_FOR_PARTS
        ).length;

        const completedTickets = tech.assignedTickets.filter((t) =>
            t.status === TicketStatus.RESOLVED || t.status === TicketStatus.CLOSED
        );

        let avgDays = 0;
        if (completedTickets.length > 0) {
            const totalDays = completedTickets.reduce((sum, ticket) => {
                const days = Math.floor(
                    (new Date(ticket.updatedAt).getTime() - new Date(ticket.createdAt).getTime()) /
                    (1000 * 60 * 60 * 24)
                );
                return sum + days;
            }, 0);
            avgDays = totalDays / completedTickets.length;
        }

        return {
            name: tech.name || '',
            email: tech.email,
            completed,
            inProgress,
            avgDays,
        };
    });

    if (technicianMetrics.length === 0) {
        return null;
    }

    return (
        <div className={styles['fullWidthCard']}>
            <h2 className={styles['chartTitle']}>Productividad por Técnico</h2>
            <TechnicianMetrics data={technicianMetrics} />
        </div>
    );
}

export async function DashboardRecentTicketsSection({ tenantId, userId }: SectionProps) {
    const tenantPrisma = getTenantPrisma(tenantId, userId);

    const recentTickets = await tenantPrisma.ticket.findMany({
        where: {},
        include: {
            customer: { select: { name: true } },
            assignedTo: { select: { name: true, email: true } },
            createdBy: { select: { name: true, email: true } },
            updatedBy: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
    });

    if (recentTickets.length === 0) {
        return null;
    }

    return (
        <div className={styles['fullWidthCard']}>
            <h2 className={styles['chartTitle']}>Tickets Recientes</h2>
            <RecentTicketsTable data={recentTickets} />
        </div>
    );
}
