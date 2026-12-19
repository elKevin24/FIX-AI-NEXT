'use client';

import React from 'react';
import { useActionState } from 'react';
import { deleteUnavailability } from '@/lib/actions/technician-actions';
import { Badge, type BadgeProps } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import styles from './AvailabilityList.module.css';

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
            <div className={styles['emptyState']}>
                No hay ausencias registradas.
            </div>
        );
    }

    return (
        <div className={styles['container']}>
            <table className={styles['table']}>
                <caption className="sr-only">Disponibilidad de técnicos</caption>
                <thead>
                    <tr>
                        <th scope="col" className={styles['th']}>Motivo</th>
                        <th scope="col" className={styles['th']}>Desde</th>
                        <th scope="col" className={styles['th']}>Hasta</th>
                        <th scope="col" className={styles['th']}>Notas</th>
                        <th scope="col" className={styles['th']}>Estado</th>
                        {canEdit && <th scope="col" className={styles['th']}>Acciones</th>}
                    </tr>
                </thead>
                <tbody>
                    {absences.map((absence) => {
                        const now = new Date();
                        const isActive = absence.startDate <= now && absence.endDate >= now;
                        const isPast = absence.endDate < now;

                        return (
                            <tr key={absence.id} className={isPast ? styles['rowPast'] : undefined}>
                                <td className={styles['td']}>
                                    <Badge variant={REASON_BADGE_VARIANT[absence.reason] || 'gray'} size="sm">
                                        {absence.reason.replace(/_/g, ' ')}
                                    </Badge>
                                </td>
                                <td className={styles['td']}>{absence.startDate.toLocaleDateString()}</td>
                                <td className={styles['td']}>{absence.endDate.toLocaleDateString()}</td>
                                <td className={styles['td']}>{absence.notes || '-'}</td>
                                <td className={styles['td']}>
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
                                    <td className={styles['td']}>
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
