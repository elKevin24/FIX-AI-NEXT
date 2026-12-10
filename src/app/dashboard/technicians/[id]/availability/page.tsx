import React from 'react';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { redirect, notFound } from 'next/navigation';
import AvailabilityList from '@/components/technicians/AvailabilityList';
import AvailabilityPageClient from './AvailabilityPageClient';
import TechnicianSpecializationsPanel from './TechnicianSpecializationsPanel';
import PageHeader from '@/components/PageHeader';
import { isAdmin, isManager, isViewer } from '@/lib/auth-utils';
import styles from './availability.module.css';

export const metadata = {
    title: 'Disponibilidad de Técnico',
    description: 'Gestiona el estado, ausencias programadas y especializaciones del técnico.',
};

export default async function AvailabilityPage(props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const session = await auth();
    if (!session?.user?.tenantId) redirect('/login');

    const tenantDb = getTenantPrisma(session.user.tenantId, session.user.id);
    const targetUserId = params.id;

    // Fetch Target User
    const targetUser = await tenantDb.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, name: true, email: true, role: true, status: true, maxConcurrentTickets: true }
    });

    if (!targetUser) notFound();

    // Security: Admin, Manager, or the User themselves (excluding VIEWER) can view/edit
    const canEdit =
        !isViewer(session.user.role) &&
        (isAdmin(session.user.role) || isManager(session.user.role) || session.user.id === targetUserId);
    if (!canEdit) {
        return <div className={styles['forbidden']} role="alert">No tienes permiso para ver esta página.</div>;
    }

    const USER_STATUS_LABELS: Record<string, string> = {
        AVAILABLE: 'Disponible',
        BUSY: 'Ocupado',
        ON_BREAK: 'En descanso',
        OFFLINE: 'Desconectado',
        ON_LEAVE: 'De permiso',
        UNAVAILABLE: 'No disponible',
    };

    const [absences, specializations] = await Promise.all([
        tenantDb.technicianUnavailability.findMany({
            where: {
                userId: targetUserId,
                user: { tenantId: session.user.tenantId },
            },
            orderBy: { startDate: 'desc' },
            take: 100,
        }),
        tenantDb.technicianSpecialization.findMany({
            where: {
                userId: targetUserId,
                user: { tenantId: session.user.tenantId },
            },
            select: { specialization: true },
        }),
    ]);

    return (
        <div className={styles['container']}>
            <PageHeader
                title={`Disponibilidad: ${targetUser.name || targetUser.email}`}
                subtitle={
                    <span>
                        Estado actual:{' '}
                        <span
                            className={
                                targetUser.status === 'AVAILABLE'
                                    ? styles['statusAvailable']
                                    : styles['statusUnavailable']
                            }
                        >
                            {USER_STATUS_LABELS[targetUser.status] || targetUser.status}
                        </span>
                    </span>
                }
                actions={<AvailabilityPageClient userId={targetUserId} />}
            />

            <TechnicianSpecializationsPanel
                userId={targetUserId}
                activeSpecializations={specializations.map((s) => s.specialization)}
                canEdit={canEdit}
            />

            <section className={styles['card']} aria-labelledby="absences-history-heading">
                <div className={styles['cardHeader']}>
                    <h2 id="absences-history-heading" className={styles['cardTitle']}>
                        Historial de Ausencias
                    </h2>
                </div>
                <AvailabilityList absences={absences} canEdit={canEdit} />
            </section>
        </div>
    );
}
