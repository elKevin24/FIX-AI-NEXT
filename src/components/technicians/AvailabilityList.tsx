'use client';

import React from 'react';
import { useActionState } from 'react';
import { deleteUnavailability } from '@/lib/technician-actions';
import { Badge, type BadgeProps } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

const styles = {
    container: { overflowX: 'auto' as const },
    table: { width: '100%', borderCollapse: 'collapse' as const, fontSize: 'var(--font-size-sm)' },
    th: {
        textAlign: 'left' as const,
        padding: '0.75rem',
        backgroundColor: 'var(--color-bg-secondary)',
        borderBottom: '1px solid var(--color-border-medium)',
        color: 'var(--color-text-secondary)',
        fontWeight: 600,
    },
    td: {
        padding: '0.75rem',
        borderBottom: '1px solid var(--color-border-light)',
        color: 'var(--color-text-primary)',
        fontVariantNumeric: 'tabular-nums' as const,
    },
    actions: { display: 'flex', gap: '0.5rem' },
};

const REASON_BADGE_VARIANT: Record<string, NonNullable<BadgeProps['variant']>> = {
    ON_VACATION: 'info',
    SICK_LEAVE: 'error',
    ON_LEAVE: 'warning',
    IN_TRAINING: 'primary',
    UNAVAILABLE: 'gray',
};

interface AvailabilityListProps {
    absences: Array<{
        id: string;
        reason: string;
        startDate: Date;
        endDate: Date;
        notes: string | null;
    }>;
    canEdit: boolean;
}

export default function AvailabilityList({ absences, canEdit }: AvailabilityListProps) {
    const DeleteButton = ({ id }: { id: string }) => {
        const [, action, isPending] = useActionState(deleteUnavailability, null);

        return (
            <form action={action}>
                <input type="hidden" name="id" value={id} />
                <Button variant="danger" size="sm" type="submit" isLoading={isPending}>
                    Eliminar
                </Button>
            </form>
        );
    };

    if (absences.length === 0) {
        return (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                No hay ausencias registradas.
            </div>
        );
    }

    return (
        <div style={styles['container']}>
            <table style={styles['table']}>
                <caption className="sr-only">Disponibilidad de técnicos</caption>
                <thead>
                    <tr>
                        <th scope="col" style={styles['th']}>Motivo</th>
                        <th scope="col" style={styles['th']}>Desde</th>
                        <th scope="col" style={styles['th']}>Hasta</th>
                        <th scope="col" style={styles['th']}>Notas</th>
                        <th scope="col" style={styles['th']}>Estado</th>
                        {canEdit && <th scope="col" style={styles['th']}>Acciones</th>}
                    </tr>
                </thead>
                <tbody>
                    {absences.map((absence) => {
                        const now = new Date();
                        const isActive = absence.startDate <= now && absence.endDate >= now;
                        const isPast = absence.endDate < now;

                        return (
                            <tr key={absence.id} style={{ opacity: isPast ? 0.65 : 1 }}>
                                <td style={styles['td']}>
                                    <Badge variant={REASON_BADGE_VARIANT[absence.reason] || 'gray'} size="sm">
                                        {absence.reason.replace(/_/g, ' ')}
                                    </Badge>
                                </td>
                                <td style={styles['td']}>{absence.startDate.toLocaleDateString()}</td>
                                <td style={styles['td']}>{absence.endDate.toLocaleDateString()}</td>
                                <td style={styles['td']}>{absence.notes || '-'}</td>
                                <td style={styles['td']}>
                                    {isActive ? (
                                        <Badge variant="success" size="sm" hasDot>
                                            Activo
                                        </Badge>
                                    ) : isPast ? (
                                        <Badge variant="gray" size="sm">
                                            Pasado
                                        </Badge>
                                    ) : (
                                        <Badge variant="warning" size="sm">
                                            Programado
                                        </Badge>
                                    )}
                                </td>
                                {canEdit && (
                                    <td style={styles['td']}>
                                        {!isPast && <DeleteButton id={absence.id} />}
                                    </td>
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
