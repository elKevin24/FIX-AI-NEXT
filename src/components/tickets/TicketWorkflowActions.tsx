'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useActionState } from 'react';
import { useRouter } from 'next/navigation';
import { updateTicketStatus } from '@/lib/actions';
import { Button } from '@/components/ui/Button';
import { CancelTicketDialog } from './actions/CancelTicketDialog';
import { ResolveTicketDialog } from './actions/ResolveTicketDialog';
import { WaitForPartsDialog } from './actions/WaitForPartsDialog';
import { AssignTechnicianDialog } from './actions/AssignTechnicianDialog';
import { TakeTicketDialog } from './actions/TakeTicketDialog';
import { ReopenTicketDialog } from './actions/ReopenTicketDialog';
import styles from './TicketWorkflowActions.module.css';

interface User {
    id: string;
    name: string | null;
    email: string;
    role: string;
}

interface TicketWorkflowActionsProps {
    ticket: {
        id: string;
        title: string;
        description: string;
        status: string;
        priority: string | null;
        assignedTo?: { id: string; name: string | null } | null;
    };
    availableUsers: User[];
    isAdmin: boolean;
    currentUserId: string;
}

export default function TicketWorkflowActions({ ticket, availableUsers, isAdmin, currentUserId }: TicketWorkflowActionsProps) {
    const router = useRouter();
    // Dialog States
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [showResolveDialog, setShowResolveDialog] = useState(false);
    const [showWaitPartsDialog, setShowWaitPartsDialog] = useState(false);
    const [showAssignDialog, setShowAssignDialog] = useState(false);
    const [showTakeDialog, setShowTakeDialog] = useState(false);
    const [showReopenDialog, setShowReopenDialog] = useState(false);

    // Direct Actions (Start, Resume, Close)
    const [startState, startAction, isStarting] = useActionState(updateTicketStatus, null);
    const [resumeState, resumeAction, isResuming] = useActionState(updateTicketStatus, null);
    const [closeState, closeAction, isClosing] = useActionState(updateTicketStatus, null);

    const lastRefreshedRef = useRef<unknown>(null);

    useEffect(() => {
        const latestSuccess = [startState, resumeState, closeState].find(
            (s) => s && typeof s === 'object' && 'success' in s && s.success && s !== lastRefreshedRef.current
        );
        if (latestSuccess) {
            lastRefreshedRef.current = latestSuccess;
            router.refresh();
        }
    }, [startState, resumeState, closeState, router]);

    const handleStatusChangeSuccess = () => {
        router.refresh();
    };

    const isAssignedToMe = ticket.assignedTo?.id === currentUserId;
    const canAct = isAdmin || isAssignedToMe || ticket.status === 'OPEN'; // Open tickets can be grabbed

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'OPEN': return 'Abierto';
            case 'IN_PROGRESS': return 'En Progreso';
            case 'WAITING_FOR_PARTS': return 'Esperando Repuestos';
            case 'WAITING_APPROVAL': return 'Esperando Aprobación';
            case 'RESOLVED': return 'Resuelto';
            case 'CLOSED': return 'Cerrado';
            case 'CANCELLED': return 'Cancelado';
            case 'REJECTED': return 'Rechazado';
            case 'DELETED': return 'Eliminado';
            default: return status;
        }
    };

    const statusClass = `status-${ticket.status.toLowerCase()}`;

    return (
        <div className={styles['container']}>
            <div className={styles['header']}>
                <h3 className={styles['title']}>Flujo de Trabajo</h3>
                <span className={`${styles['statusBadge']} ${styles[statusClass]}`}>
                    {getStatusLabel(ticket.status)}
                </span>
            </div>

            <div className={styles['actionsGrid']}>
                {/* OPEN Actions */}
                {ticket.status === 'OPEN' && (
                    <>
                        <form action={startAction}>
                            <input type="hidden" name="ticketId" value={ticket.id} />
                            <input type="hidden" name="status" value="IN_PROGRESS" />
                            <input type="hidden" name="note" value="Inicio de reparación" />
                            <Button 
                                variant="primary" 
                                type="submit" 
                                isLoading={isStarting}
                                disabled={!canAct}
                            >
                                ▶ Iniciar Reparación
                            </Button>
                        </form>

                        <Button 
                            variant="secondary" 
                            onClick={() => setShowAssignDialog(true)}
                            disabled={!isAdmin} // Only admin usually assigns manually, or self-assign logic (not implemented here yet)
                        >
                            👤 Asignar
                        </Button>

                        <Button 
                            variant="danger" 
                            onClick={() => setShowCancelDialog(true)}
                            disabled={!canAct}
                        >
                            ✕ Cancelar
                        </Button>
                    </>
                )}

                {/* IN_PROGRESS Actions */}
                {ticket.status === 'IN_PROGRESS' && (
                    <>
                        <Button 
                            variant="success" 
                            onClick={() => setShowResolveDialog(true)}
                            disabled={!canAct}
                        >
                            ✅ Marcar Resuelto
                        </Button>

                        <Button 
                            variant="warning" 
                            onClick={() => setShowWaitPartsDialog(true)}
                            disabled={!canAct}
                        >
                            ⏸ Pausar (Repuestos)
                        </Button>

                        <Button 
                            variant="danger" 
                            onClick={() => setShowCancelDialog(true)}
                            disabled={!canAct}
                        >
                            ✕ Cancelar
                        </Button>
                    </>
                )}

                {/* WAITING_FOR_PARTS Actions */}
                {ticket.status === 'WAITING_FOR_PARTS' && (
                    <>
                         <form action={resumeAction}>
                            <input type="hidden" name="ticketId" value={ticket.id} />
                            <input type="hidden" name="status" value="IN_PROGRESS" />
                            <input type="hidden" name="note" value="Reanudado desde espera" />
                            <Button 
                                variant="primary" 
                                type="submit" 
                                isLoading={isResuming}
                                disabled={!canAct}
                            >
                                ▶ Reanudar
                            </Button>
                        </form>

                        <Button 
                            variant="danger" 
                            onClick={() => setShowCancelDialog(true)}
                            disabled={!canAct}
                        >
                            ✕ Cancelar
                        </Button>
                    </>
                )}

                {/* WAITING_APPROVAL Actions */}
                {ticket.status === 'WAITING_APPROVAL' && (
                    <>
                        <form action={resumeAction}>
                            <input type="hidden" name="ticketId" value={ticket.id} />
                            <input type="hidden" name="status" value="IN_PROGRESS" />
                            <input type="hidden" name="note" value="Aprobado y reanudado en progreso" />
                            <Button
                                variant="primary"
                                type="submit"
                                isLoading={isResuming}
                                disabled={!isAdmin}
                            >
                                ▶ Aprobar y Reanudar
                            </Button>
                        </form>

                        <Button
                            variant="danger"
                            onClick={() => setShowCancelDialog(true)}
                            disabled={!canAct}
                        >
                            ✕ Cancelar
                        </Button>
                    </>
                )}

                 {/* RESOLVED Actions */}
                 {ticket.status === 'RESOLVED' && (
                    <>
                        <form action={closeAction}>
                            <input type="hidden" name="ticketId" value={ticket.id} />
                            <input type="hidden" name="status" value="CLOSED" />
                            <input type="hidden" name="note" value="Entrega final al cliente" />
                            <Button 
                                variant="success" 
                                type="submit" 
                                isLoading={isClosing}
                                disabled={!canAct}
                            >
                                📦 Entregar y Cerrar
                            </Button>
                        </form>

                        <Button 
                            variant="secondary" 
                            type="button"
                            onClick={() => setShowReopenDialog(true)}
                            disabled={!canAct}
                        >
                            ↩ Reabrir
                        </Button>
                    </>
                )}

                {/* CLOSED/CANCELLED Actions */}
                {(ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') && (
                    <Button 
                        variant="secondary" 
                        type="button"
                        onClick={() => setShowReopenDialog(true)}
                        disabled={!isAdmin}
                    >
                        ↩ Reabrir Caso
                    </Button>
                )}
            </div>

            {/* Render Dialogs — montaje condicional (#70): montar solo al abrir
                para que cada apertura nazca con estado limpio; si el diálogo
                vive siempre montado, el useActionState del éxito anterior
                persiste y su effect re-dispara onClose al reabrir. */}
            {showTakeDialog && (
            <TakeTicketDialog
                ticketId={ticket.id}
                ticketTitle={ticket.title}
                isOpen={showTakeDialog}
                onClose={() => setShowTakeDialog(false)}
                onSuccess={handleStatusChangeSuccess}
            />
            )}

            {showReopenDialog && (
            <ReopenTicketDialog
                ticketId={ticket.id}
                isOpen={showReopenDialog}
                onClose={() => setShowReopenDialog(false)}
                onSuccess={handleStatusChangeSuccess}
            />
            )}

            {showCancelDialog && (
            <CancelTicketDialog
                ticketId={ticket.id}
                isOpen={showCancelDialog}
                onClose={() => setShowCancelDialog(false)}
                onSuccess={handleStatusChangeSuccess}
            />
            )}

            {showResolveDialog && (
            <ResolveTicketDialog
                ticketId={ticket.id}
                isOpen={showResolveDialog}
                onClose={() => setShowResolveDialog(false)}
                onSuccess={handleStatusChangeSuccess}
            />
            )}

            {showWaitPartsDialog && (
            <WaitForPartsDialog
                ticketId={ticket.id}
                isOpen={showWaitPartsDialog}
                onClose={() => setShowWaitPartsDialog(false)}
                onSuccess={handleStatusChangeSuccess}
            />
            )}

            {showAssignDialog && (
            <AssignTechnicianDialog
                ticketId={ticket.id}
                currentTitle={ticket.title}
                currentDescription={ticket.description}
                currentStatus={ticket.status}
                currentPriority={ticket.priority || ''}
                users={availableUsers}
                isOpen={showAssignDialog}
                onClose={() => setShowAssignDialog(false)}
                onSuccess={handleStatusChangeSuccess}
            />
            )}
        </div>
    );
}
