import { Suspense } from 'react';
import { auth } from "@/auth";
import { isSuperAdmin } from "@/lib/authz";
import { hasPermission } from "@/lib/auth-utils";
import type { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import styles from './page.module.css';
import PageHeader from '@/components/PageHeader';
import { DashboardSkeleton } from '@/components/ui/DashboardSkeleton';
import {
  DashboardStatsSection,
  DashboardChartsSection,
  DashboardTechnicianSection,
  DashboardRecentTicketsSection,
} from '@/components/dashboard/DashboardSections';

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
    const userId = session.user.id;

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

    return (
        <div className={styles['dashboard']}>
            <PageHeader
                title="Dashboard"
                subtitle={`Bienvenido de vuelta, ${session?.user?.name || session?.user?.email}`}
                search
                superAdmin={isSuperAdminUser}
            />

            <Suspense fallback={<DashboardSkeleton variant="stats" label="Cargando indicadores..." />}>
                <DashboardStatsSection tenantId={tenantId} userId={userId} />
            </Suspense>

            <Suspense fallback={<DashboardSkeleton variant="cards" label="Cargando gráficas y tickets urgentes..." />}>
                <DashboardChartsSection tenantId={tenantId} userId={userId} />
            </Suspense>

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

            <Suspense fallback={<DashboardSkeleton variant="fullCard" label="Cargando productividad..." />}>
                <DashboardTechnicianSection tenantId={tenantId} userId={userId} />
            </Suspense>

            <Suspense fallback={<DashboardSkeleton variant="table" label="Cargando tickets recientes..." />}>
                <DashboardRecentTicketsSection tenantId={tenantId} userId={userId} />
            </Suspense>
        </div>
    );
}
