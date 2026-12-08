import { auth } from "@/auth";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { isSuperAdmin } from "@/lib/authz";
import { hasPermission } from "@/lib/auth-utils";
import type { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import styles from './page.module.css';
import TicketsByStatusChart from '@/components/dashboard/TicketsByStatusChart';
import UrgentTicketsWidget from '@/components/dashboard/UrgentTicketsWidget';
import TechnicianMetrics from '@/components/dashboard/TechnicianMetrics';
import PageHeader from '@/components/PageHeader';
import { StatCard } from '@/components/dashboard/StatCard';
import { getFinancialStats } from "@/lib/invoice-actions";
import { getPOSSalesStats } from "@/lib/pos-actions";
import { 
  BarChart3, 
  Clock, 
  CheckCircle2, 
  Users, 
  CircleDollarSign, 
  FileText, 
  ShoppingCart, 
  Wrench 
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import RecentTicketsTable from '@/components/dashboard/RecentTicketsTable';

// Define types locally since they may not be exported yet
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

export const metadata = {
  title: 'Panel Principal',
  description: 'Vista general del taller: tickets activos, ingresos, productividad de técnicos y métricas en tiempo real.',
  openGraph: {
    title: 'Dashboard | FIX Workshop',
    description: 'Vista general del taller: tickets activos, ingresos, productividad de técnicos y métricas en tiempo real.',
  },
};

export default async function DashboardPage() {
    const session = await auth();

    if (!session?.user?.id || !session?.user?.tenantId) {
        redirect('/login');
    }

    const isSuperAdminUser = isSuperAdmin(session.user);
    const tenantId = session.user.tenantId;
    const tenantPrisma = getTenantPrisma(tenantId, session.user.id);
    const userRole = session.user.role as UserRole;
    const canViewAllTickets =
        isSuperAdminUser || hasPermission(userRole, 'canViewAllTickets');
    const ticketAccessWhere = canViewAllTickets
        ? {}
        : {
              OR: [
                  { assignedToId: session.user.id },
                  { status: TicketStatus.OPEN, assignedToId: null },
              ],
          };

    const canViewFinancialStats =
        hasPermission(userRole, 'canGenerateInvoices') ||
        hasPermission(userRole, 'canRegisterPayments') ||
        hasPermission(userRole, 'canCancelInvoices');
    const canViewPOSStats =
        hasPermission(userRole, 'canCreatePOSSale') ||
        hasPermission(userRole, 'canVoidPOSSale') ||
        hasPermission(userRole, 'canManageQuotations');

    // Fetch all statistics in parallel
    const [
        activeTickets,
        pendingParts,
        completedToday,
        totalCustomers,
        ticketsByStatus,
        urgentTickets,
        technicianStats,
        recentTickets,
        financialStats,
        posStats,
    ] = await Promise.all([
        // Active tickets (OPEN + WAITING_APPROVAL + IN_PROGRESS)
        tenantPrisma.ticket.count({
            where: {
                tenantId, // Explicitly kept as count() is not intercepted by current wrapper
                ...ticketAccessWhere,
                status: { in: [TicketStatus.OPEN, TicketStatus.WAITING_APPROVAL, TicketStatus.IN_PROGRESS] },
            },
        }),
        // Tickets waiting for parts
        tenantPrisma.ticket.count({
            where: {
                tenantId,
                ...ticketAccessWhere,
                status: TicketStatus.WAITING_FOR_PARTS,
            },
        }),
        // Completed today
        tenantPrisma.ticket.count({
            where: {
                tenantId,
                ...ticketAccessWhere,
                status: TicketStatus.RESOLVED,
                updatedAt: {
                    gte: new Date(new Date().setHours(0, 0, 0, 0)),
                },
            },
        }),
        // Total customers
        tenantPrisma.customer.count({
            where: { tenantId },
        }),
        // Tickets grouped by status
        tenantPrisma.ticket.groupBy({
            by: ['status'],
            where: {
                tenantId, // Explicitly kept
                ...ticketAccessWhere,
            },
            _count: {
                id: true,
            },
        }),
        // Urgent tickets (HIGH or URGENT priority, not resolved/closed)
        tenantPrisma.ticket.findMany({
            where: {
                // tenantId auto-injected by findMany wrapper
                ...ticketAccessWhere,
                priority: { in: [TicketPriority.HIGH, TicketPriority.URGENT] },
                status: { notIn: [TicketStatus.RESOLVED, TicketStatus.CLOSED, TicketStatus.CANCELLED, TicketStatus.REJECTED, TicketStatus.DELETED] },
            },
            include: {
                customer: {
                    select: {
                        name: true,
                    },
                },
            },
            orderBy: [
                { priority: 'desc' },
                { createdAt: 'asc' },
            ],
            take: 10,
        }),
        // Technician statistics
        tenantPrisma.user.findMany({
            where: {
                // tenantId auto-injected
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
        }),
        // Recent tickets (last 5)
        tenantPrisma.ticket.findMany({
            // tenantId auto-injected
            where: ticketAccessWhere, 
            include: {
                customer: {
                    select: {
                        name: true,
                    },
                },
                assignedTo: {
                    select: {
                        name: true,
                        email: true,
                    },
                },
                createdBy: {
                    select: {
                        name: true,
                        email: true,
                    },
                },
                updatedBy: {
                    select: {
                        name: true,
                        email: true,
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
            take: 5,
        }),
        canViewFinancialStats ? getFinancialStats() : Promise.resolve(null),
        canViewPOSStats ? getPOSSalesStats() : Promise.resolve(null),
    ]);

    // Format currency


    const totalIncome = (financialStats?.totalPaid || 0) + (posStats?.totalSales || 0);
    const pendingCollection = financialStats?.totalPending || 0;

    // Transform tickets by status for chart
    const statusChartData = ticketsByStatus.map((item: any) => ({
        status: item.status,
        count: item._count.id,
    }));

    // Calculate technician metrics
    const technicianMetrics = technicianStats.map((tech: any) => {
        const completed = tech.assignedTickets.filter((t: any) =>
            t.status === TicketStatus.RESOLVED || t.status === TicketStatus.CLOSED
        ).length;

        const inProgress = tech.assignedTickets.filter((t: any) =>
            t.status === TicketStatus.OPEN || t.status === TicketStatus.WAITING_APPROVAL || t.status === TicketStatus.IN_PROGRESS || t.status === TicketStatus.WAITING_FOR_PARTS
        ).length;

        // Calculate average days to complete
        const completedTickets = tech.assignedTickets.filter((t: any) =>
            t.status === TicketStatus.RESOLVED || t.status === TicketStatus.CLOSED
        );

        let avgDays = 0;
        if (completedTickets.length > 0) {
            const totalDays = completedTickets.reduce((sum: number, ticket: any) => {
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

    return (
        <div className={styles['dashboard']}>
            <PageHeader
                title="Dashboard"
                subtitle={`Bienvenido de vuelta, ${session?.user?.name || session?.user?.email}`}
                search
                superAdmin={isSuperAdminUser}
            />

            {/* Stats Grid */}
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

            {/* Financial Stats Grid */}
            {(canViewFinancialStats || canViewPOSStats) && (
                <div className={styles['statsGrid']}>
                    <StatCard 
                        title="Ingresos Totales"
                        value={formatCurrency(totalIncome)}
                        label={canViewFinancialStats && canViewPOSStats ? "Facturación + POS" : canViewFinancialStats ? "Facturación" : "POS"}
                        icon={<CircleDollarSign size={20} />}
                    />
                    {canViewFinancialStats && (
                        <StatCard 
                            title="Cuentas por Cobrar"
                            value={formatCurrency(pendingCollection)}
                            label="Facturas pendientes"
                            icon={<FileText size={20} />}
                        />
                    )}
                    {canViewPOSStats && (
                        <StatCard 
                            title="Ventas POS"
                            value={posStats?.salesCount || 0}
                            label="Ventas directas"
                            icon={<ShoppingCart size={20} />}
                        />
                    )}
                    {canViewFinancialStats && (
                        <StatCard 
                            title="Mano de Obra"
                            value={formatCurrency(financialStats?.totalLaborIncome || 0)}
                            label="Ingresos por servicio"
                            icon={<Wrench size={20} />}
                        />
                    )}
                </div>
            )}

            {/* Charts and Widgets Grid */}
            <div className={styles['chartsGrid']}>
                {/* Tickets by Status */}
                <div className={styles['chartCard']}>
                    <h2 className={styles['chartTitle']}>Tickets por Estado</h2>
                    <TicketsByStatusChart data={statusChartData} />
                </div>

                {/* Urgent Tickets */}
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

            {/* Technician Metrics */}
            {technicianMetrics.length > 0 && (
                <div className={styles['fullWidthCard']}>
                    <h2 className={styles['chartTitle']}>Productividad por Técnico</h2>
                    <TechnicianMetrics data={technicianMetrics} />
                </div>
            )}

            {/* Recent Tickets */}
            {recentTickets.length > 0 && (
                <div className={styles['fullWidthCard']}>
                    <h2 className={styles['chartTitle']}>Tickets Recientes</h2>
                    <RecentTicketsTable data={recentTickets as any} />
                </div>
            )}
        </div>
    );
}