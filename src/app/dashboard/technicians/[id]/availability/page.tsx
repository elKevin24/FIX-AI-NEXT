import React from 'react';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { redirect, notFound } from 'next/navigation';
import AvailabilityList from '@/components/technicians/AvailabilityList';
import AvailabilityPageClient from './AvailabilityPageClient';
import PageHeader from '@/components/PageHeader';
import { isAdmin } from '@/lib/auth-utils';
import styles from './availability.module.css';

export const metadata = {
    title: 'Disponibilidad de Técnico',
    description: 'Gestiona el estado, ausencias programadas y especializaciones del técnico.',
};

export default async function AvailabilityPage(props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const session = await auth();
    if (!session?.user) redirect('/login');

    const tenantDb = getTenantPrisma(session.user.tenantId, session.user.id);
    const targetUserId = params.id;

    // Fetch Target User
    const targetUser = await tenantDb.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, name: true, email: true, role: true, status: true, maxConcurrentTickets: true }
    });

    if (!targetUser) notFound();

    // Security: Only Admin or the User themselves can view/edit
    const canEdit = isAdmin(session.user.role) || session.user.id === targetUserId;
    if (!canEdit) {
        return <div className={styles['forbidden']} role="alert">No tienes permiso para ver esta página.</div>;
    }

    // Fetch Unavailabilities
    const absences = await tenantDb.technicianUnavailability.findMany({
        where: { userId: targetUserId },
        orderBy: { startDate: 'desc' }
    });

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
                            {targetUser.status}
                        </span>
                    </span>
                }
                actions={<AvailabilityPageClient userId={targetUserId} />}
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
