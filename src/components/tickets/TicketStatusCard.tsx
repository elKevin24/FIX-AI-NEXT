'use client';

import { useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { publicCustomerApproval } from '@/lib/actions';
import { formatDateTime as formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import styles from './TicketStatusCard.module.css';

interface TicketWithTenant {
    id: string;
    ticketNumber?: string | null;
    title: string;
    description: string;
    status: string;
    priority?: string | null;
    deviceType?: string | null;
    deviceModel?: string | null;
    serialNumber?: string | null;
    accessories?: string | null;
    checkInNotes?: string | null;
    createdAt: Date | string;
    updatedAt: Date | string;
    tenant: {
        id: string;
        name: string;
    };
    assignedTo?: {
        id: string;
        name: string | null;
        email?: string | null;
    } | null;
}

const STATUS_LABELS: Record<string, string> = {
    OPEN: 'Abierto',
    WAITING_APPROVAL: 'Esperando aprobación',
    IN_PROGRESS: 'En progreso',
    WAITING_FOR_PARTS: 'Esperando repuestos',
    RESOLVED: 'Resuelto',
    CLOSED: 'Cerrado',
    CANCELLED: 'Cancelado',
    REJECTED: 'Rechazado',
    DELETED: 'Eliminado',
};

const PRIORITY_LABELS: Record<string, string> = {
    LOW: 'Baja',
    MEDIUM: 'Media',
    HIGH: 'Alta',
    URGENT: 'Urgente',
};

const APPROVAL_TOKEN_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface TicketStatusCardProps {
    ticket: TicketWithTenant;
    approvalToken?: string;
}

export default function TicketStatusCard({ ticket, approvalToken }: TicketStatusCardProps) {
    const [updatedStatus, setUpdatedStatus] = useState<string | null>(null);
    const [pendingAction, setPendingAction] = useState<'APPROVE' | 'REJECT' | null>(null);
    const [showRejectionForm, setShowRejectionForm] = useState(false);
    const [rejectionReason, setRejectionReason] = useState('');
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const rejectionFormId = useId();
    const rejectionReasonId = useId();

    if (!ticket) {
        return (
            <div
                role="alert"
                style={{
                    padding: '16px',
                    color: 'var(--color-error-800)',
                    backgroundColor: 'var(--color-error-50)',
                    borderRadius: 'var(--radius-base)',
                    border: '1px solid var(--color-error-200)',
                }}
            >
                Error: No se recibió información del ticket
            </div>
        );
    }

    const getStatusClass = (status: string) => {
        switch (status) {
            case 'OPEN':
                return `${styles['statusBadge']} ${styles['statusOpen']}`;
            case 'IN_PROGRESS':
                return `${styles['statusBadge']} ${styles['statusInProgress']}`;
            case 'WAITING_FOR_PARTS':
                return `${styles['statusBadge']} ${styles['statusWaitingForParts']}`;
            case 'WAITING_APPROVAL':
                return `${styles['statusBadge']} ${styles['statusWaitingApproval']}`;
            case 'RESOLVED':
                return `${styles['statusBadge']} ${styles['statusResolved']}`;
            case 'CLOSED':
                return `${styles['statusBadge']} ${styles['statusClosed']}`;
            case 'CANCELLED':
            case 'REJECTED':
            case 'DELETED':
                return `${styles['statusBadge']} ${styles['statusCancelled']}`;
            default:
                return `${styles['statusBadge']} ${styles['statusClosed']}`;
        }
    };

    const currentStatus = updatedStatus || ticket.status || 'OPEN';
    const canRespondToApproval = Boolean(approvalToken && APPROVAL_TOKEN_REGEX.test(approvalToken));

    const handleApproval = async (action: 'APPROVE' | 'REJECT') => {
        setPendingAction(action);
        setFeedback(null);

        try {
            const result = await publicCustomerApproval(
                ticket.id,
                action,
                action === 'REJECT' ? rejectionReason.trim() || undefined : undefined,
                approvalToken,
            );

            if (result.success) {
                setUpdatedStatus(result.newStatus);
                setFeedback({ type: 'success', message: result.message });
                setShowRejectionForm(false);
                setRejectionReason('');
            } else {
                setFeedback({ type: 'error', message: result.message });
            }
        } catch {
            setFeedback({
                type: 'error',
                message: 'No se pudo procesar la solicitud. Inténtalo nuevamente.',
            });
        } finally {
            setPendingAction(null);
        }
    };

    const handleRejectionSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        await handleApproval('REJECT');
    };

    const displayStatus = STATUS_LABELS[currentStatus] || 'Desconocido';
    const displayPriority = ticket.priority ? PRIORITY_LABELS[ticket.priority] || 'Desconocida' : '';
    const displayId = ticket.ticketNumber || (ticket.id ? ticket.id.split('-')[0] : '???');
    const tenantName = ticket.tenant?.name || 'Taller de Servicio';
    const isHighPriority = ticket.priority === 'HIGH' || ticket.priority === 'URGENT';

    return (
        <div className={styles['container']}>
            <div className={styles['card']}>
                {/* Header */}
                <div className={styles['header']}>
                    <div>
                        <div className={styles['titleRow']}>
                            <h1 className={styles['title']}>{ticket.title || 'Orden de Servicio'}</h1>
                            <span className={getStatusClass(currentStatus)}>
                                {displayStatus}
                            </span>
                        </div>
                        <div className={styles['metaRow']}>
                            <span>Orden: <strong>#{displayId}</strong></span>
                            <span>•</span>
                            <span>{tenantName}</span>
                        </div>
                    </div>

                    {ticket.priority && (
                        <div className={styles['priorityBadge']}>
                            <span
                                className={`${styles['priorityDot']} ${
                                    isHighPriority ? styles['priorityHigh'] : styles['priorityNormal']
                                }`}
                                aria-hidden="true"
                            />
                            <span>Prioridad {displayPriority}</span>
                        </div>
                    )}
                </div>

                {/* Grid Details */}
                <div className={styles['grid']}>
                    <div className={styles['cell']}>
                        <span className={styles['cellLabel']}>Fecha de Ingreso</span>
                        <span className={styles['cellValue']}>{ticket.createdAt ? formatDate(ticket.createdAt) : '-'}</span>
                    </div>
                    <div className={styles['cell']}>
                        <span className={styles['cellLabel']}>Última Actualización</span>
                        <span className={styles['cellValue']}>{ticket.updatedAt ? formatDate(ticket.updatedAt) : '-'}</span>
                    </div>
                    <div className={styles['cell']}>
                        <span className={styles['cellLabel']}>Técnico Asignado</span>
                        <span className={styles['cellValue']}>{ticket.assignedTo?.name || 'En asignación'}</span>
                    </div>
                    <div className={styles['cell']}>
                        <span className={styles['cellLabel']}>Equipo / Modelo</span>
                        <span className={styles['cellValue']}>
                            {ticket.deviceType ? `${ticket.deviceType} ${ticket.deviceModel || ''}` : ticket.deviceModel || 'N/A'}
                        </span>
                    </div>
                </div>

                {/* Body */}
                <div className={styles['body']}>
                    <h3 className={styles['sectionTitle']}>Diagnóstico / Descripción del Problema</h3>
                    <p className={styles['description']}>
                        {ticket.description || 'Sin descripción detallada registrada.'}
                    </p>

                    {(ticket.accessories || ticket.checkInNotes) && (
                        <div className={styles['extraSection']}>
                            {ticket.accessories && (
                                <div>
                                    <h4 className={styles['sectionTitle']}>Accesorios Recibidos</h4>
                                    <div className={styles['extraBox']}>
                                        {ticket.accessories}
                                    </div>
                                </div>
                            )}
                            {ticket.checkInNotes && (
                                <div>
                                    <h4 className={styles['sectionTitle']}>Estado Físico / Observaciones</h4>
                                    <div className={styles['extraBox']}>
                                        {ticket.checkInNotes}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {currentStatus === 'WAITING_APPROVAL' && canRespondToApproval && (
                        <section
                            className={styles['approvalSection']}
                            aria-label="Decisión sobre el presupuesto"
                            aria-busy={pendingAction !== null}
                        >
                            <h3 className={styles['sectionTitle']}>Respuesta al presupuesto</h3>
                            <p className={styles['approvalText']}>
                                Indica si autorizas el presupuesto para continuar con la reparación.
                            </p>
                            <div className={styles['approvalActions']}>
                                <Button
                                    type="button"
                                    variant="success"
                                    size="sm"
                                    onClick={() => { void handleApproval('APPROVE'); }}
                                    disabled={pendingAction !== null}
                                    isLoading={pendingAction === 'APPROVE'}
                                >
                                    {pendingAction === 'APPROVE' ? 'Aprobando...' : 'Aprobar presupuesto'}
                                </Button>
                                <Button
                                    type="button"
                                    variant="danger"
                                    size="sm"
                                    onClick={() => setShowRejectionForm((visible) => !visible)}
                                    disabled={pendingAction !== null}
                                    aria-expanded={showRejectionForm}
                                    aria-controls={rejectionFormId}
                                >
                                    Rechazar presupuesto
                                </Button>
                            </div>

                            {showRejectionForm && (
                                <form
                                    id={rejectionFormId}
                                    className={styles['rejectionForm']}
                                    onSubmit={handleRejectionSubmit}
                                >
                                    <label htmlFor={rejectionReasonId} className={styles['rejectionLabel']}>
                                        Motivo del rechazo (opcional)
                                    </label>
                                    <textarea
                                        id={rejectionReasonId}
                                        className={styles['rejectionReason']}
                                        value={rejectionReason}
                                        onChange={(event) => setRejectionReason(event.target.value)}
                                        disabled={pendingAction !== null}
                                        rows={3}
                                        maxLength={1000}
                                    />
                                    <div className={styles['approvalActions']}>
                                        <Button
                                            type="submit"
                                            variant="danger"
                                            size="sm"
                                            disabled={pendingAction !== null}
                                            isLoading={pendingAction === 'REJECT'}
                                        >
                                            {pendingAction === 'REJECT' ? 'Rechazando...' : 'Confirmar rechazo'}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => setShowRejectionForm(false)}
                                            disabled={pendingAction !== null}
                                        >
                                            Cancelar
                                        </Button>
                                    </div>
                                </form>
                            )}
                        </section>
                    )}

                    {feedback && (
                        <p
                            className={`${styles['feedback']} ${feedback.type === 'error' ? styles['feedbackError'] : styles['feedbackSuccess']}`}
                            role={feedback.type === 'error' ? 'alert' : 'status'}
                            aria-live={feedback.type === 'error' ? 'assertive' : 'polite'}
                        >
                            {feedback.message}
                        </p>
                    )}
                </div>

                {/* Footer */}
                <div className={styles['footer']}>
                    <span>FIX-AI Workshop Tracker</span>
                    <Link href="/login" className={styles['link']}>
                        Acceso para Personal
                    </Link>
                </div>
            </div>
        </div>
    );
}