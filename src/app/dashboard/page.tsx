import { Suspense } from 'react';
import { auth } from "@/auth";
import { isSuperAdmin } from "@/lib/authz";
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

            <Suspense fallback={<DashboardSkeleton variant="fullCard" label="Cargando productividad..." />}>
                <DashboardTechnicianSection tenantId={tenantId} userId={userId} />
            </Suspense>

            <Suspense fallback={<DashboardSkeleton variant="table" label="Cargando tickets recientes..." />}>
                <DashboardRecentTicketsSection tenantId={tenantId} userId={userId} />
            </Suspense>
        </div>
    );
}
