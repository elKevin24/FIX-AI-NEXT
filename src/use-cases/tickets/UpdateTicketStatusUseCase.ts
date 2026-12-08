import 'server-only';

import { getTenantPrisma } from '@/lib/tenant-prisma';
import { createNotification } from '@/lib/notification-service';
import { notifyTicketStatusChange } from '@/lib/ticket-notifications';
import type { Prisma, TicketStatus, UserRole } from '@prisma/client';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { canTransitionTo } from '@/lib/ticket-state-machine';
import { AuthorizationError, requireTicketStatusPermission } from '@/lib/auth-utils';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';

export interface UpdateTicketStatusParams {
    ticketId: string;
    status: TicketStatus;
    note?: string | null;
    tenantId: string;
    userId: string;
    userRole: UserRole;
}

type TenantDb = ReturnType<typeof getTenantPrisma>;

export interface UpdateTicketStatusDependencies {
    db?: TenantDb;
    statusNotifier?: typeof notifyTicketStatusChange;
    techNotifier?: typeof createNotification;
}

export class UpdateTicketStatusUseCase {
    static async execute(
        { ticketId, status, note, tenantId, userId, userRole }: UpdateTicketStatusParams,
        deps?: UpdateTicketStatusDependencies
    ) {
        const tenantDb = deps?.db ?? getTenantPrisma(tenantId, userId);
        const notifyStatus = deps?.statusNotifier ?? notifyTicketStatusChange;
        const notifyTech = deps?.techNotifier ?? createNotification;
        
        const existingTicket = await tenantDb.ticket.findUnique({
            where: { id: ticketId },
            include: { partsUsed: true, customer: true, assignedTo: { select: SAFE_USER_SELECT } }
        });

        if (!existingTicket) {
             throw new NotFoundError('Ticket', ticketId);
        }

        if (userRole === 'TECHNICIAN' && existingTicket.assignedToId !== userId) {
            throw new AuthorizationError('Solo puedes cambiar el estado de tickets asignados a ti');
        }

        // Consult domain state machine and RBAC permission
        if (status !== existingTicket.status) {
            if (!canTransitionTo(existingTicket.status, status)) {
                throw new ValidationError(
                    `Transición no permitida: No se puede cambiar el estado de '${existingTicket.status}' a '${status}'`,
                    'status'
                );
            }
            requireTicketStatusPermission(userRole, existingTicket.status, status);
        }

        const isTerminal = status === 'CANCELLED' || status === 'DELETED';

        if (isTerminal) {
            if (!note || note.trim().length < 10) {
                throw new ValidationError(
                    status === 'DELETED'
                        ? 'Debes ingresar un motivo de eliminación de al menos 10 caracteres'
                        : 'Debes ingresar un motivo de cancelación de al menos 10 caracteres',
                    'note'
                );
            }
        }

        await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
             // We cannot use getTenantPrisma with tx because tx doesn't support $extends.
             // We must apply the tenant constraint manually.
             
             if (isTerminal && existingTicket.status !== 'CANCELLED' && existingTicket.status !== 'DELETED') {
                 if (existingTicket.partsUsed.length > 0) {
                     for (const usage of existingTicket.partsUsed) {
                         await tx.partUsage.delete({
                             where: { id: usage.id, ticketId: existingTicket.id }
                          });
                     }
                 }
             }

             const updateData: Prisma.TicketUncheckedUpdateInput = { status, updatedById: userId };
             if (isTerminal && note) {
                 updateData.cancellationReason = note;
             }

             await tx.ticket.update({
                 where: { id: ticketId, tenantId: existingTicket.tenantId },
                 data: updateData
             });

             await tx.auditLog.create({
                data: {
                    action: status === 'DELETED' ? 'TICKET_DELETED' : 'TICKET_STATUS_CHANGED',
                    module: 'TICKETS',
                    details: JSON.stringify({ id: existingTicket.id, oldStatus: existingTicket.status, newStatus: status }),
                    userId,
                    tenantId: existingTicket.tenantId,
                    entityType: 'Ticket',
                    entityId: existingTicket.id,
                }
             });

             if (note) {
                await tx.ticketNote.create({
                    data: {
                        content: note,
                        ticketId: ticketId,
                        authorId: userId,
                        isInternal: true
                    }
                });
             }
        });

        if (status !== existingTicket.status) {
             try {
                await notifyStatus(
                    {
                        id: existingTicket.id,
                        ticketNumber: existingTicket.ticketNumber,
                        publicAccessToken: existingTicket.publicAccessToken,
                        title: existingTicket.title,
                        status: existingTicket.status,
                        tenantId: existingTicket.tenantId,
                        customerId: existingTicket.customerId,
                        customer: existingTicket.customer,
                        assignedToId: existingTicket.assignedToId,
                        deviceType: existingTicket.deviceType || 'PC',
                        deviceModel: existingTicket.deviceModel || '',
                        assignedTo: existingTicket.assignedTo,
                    }, 
                    { 
                        oldStatus: existingTicket.status, 
                        newStatus: status,
                        note: undefined,
                        isInternal: true,
                    }
                 );
             } catch (e) {
                 console.error('Notification error', e);
             }
        }

        if (existingTicket.assignedToId && existingTicket.assignedToId !== userId) {
            await notifyTech({
                userId: existingTicket.assignedToId,
                tenantId: tenantId,
                type: 'INFO',
                title: 'Estado del Ticket Actualizado',
                message: `El ticket #${existingTicket.ticketNumber} cambió a estado ${status}`,
                link: `/dashboard/tickets/${ticketId}`
            });
        }

        return true;
    }
}
