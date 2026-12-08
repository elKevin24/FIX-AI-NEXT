import 'server-only';

import type { Prisma, TicketPriority, UserRole } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { notifyTicketStatusChange, notifyTechnicianAssigned } from '@/lib/ticket-notifications';
import { UpdateTicketInput } from '@/lib/schemas';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';
import { ValidationError } from '@/lib/errors';
import { AuthorizationError, requirePermission, requireTicketStatusPermission } from '@/lib/auth-utils';
import { canTransitionTo } from '@/lib/ticket-state-machine';

export interface UpdateTicketParams {
    validatedData: UpdateTicketInput;
    tenantId: string;
    userId: string;
    userRole: UserRole;
    userName?: string;
}

export class UpdateTicketUseCase {
    static async execute({ validatedData, tenantId, userId, userRole, userName }: UpdateTicketParams) {
        requirePermission(userRole, 'canEditTickets');

        const tenantDb = getTenantPrisma(tenantId, userId);
        
        const { 
            ticketId, title, description, status, priority, assignedToId,
            deviceType, deviceModel, serialNumber, accessories, checkInNotes, cancellationReason
        } = validatedData;

        const existingTicket = await tenantDb.ticket.findUnique({
            where: { id: ticketId },
            include: { partsUsed: true, customer: true, assignedTo: { select: SAFE_USER_SELECT } }
        });

        if (!existingTicket) {
             throw new Error('Ticket no encontrado');
        }

        if (userRole === 'TECHNICIAN' && existingTicket.assignedToId !== userId) {
            throw new AuthorizationError('Solo puedes modificar tickets asignados a ti');
        }

        const isTerminal = status === 'CANCELLED' || status === 'DELETED';

        if (status && status !== existingTicket.status) {
            if (!canTransitionTo(existingTicket.status, status)) {
                throw new ValidationError(
                    `Transición no permitida: No se puede cambiar el estado de '${existingTicket.status}' a '${status}'`,
                    'status'
                );
            }
            requireTicketStatusPermission(userRole, existingTicket.status, status);

            if (isTerminal && (!cancellationReason || cancellationReason.trim().length < 10)) {
                throw new ValidationError(
                    status === 'DELETED'
                        ? 'Debes ingresar un motivo de eliminación de al menos 10 caracteres'
                        : 'Debes ingresar un motivo de cancelación de al menos 10 caracteres',
                    'cancellationReason'
                );
            }
        }

        if (assignedToId !== undefined && assignedToId !== existingTicket.assignedToId) {
            requirePermission(userRole, 'canAssignTickets', 'No tienes permiso para asignar tickets');
        }

        const updateData: Prisma.TicketUncheckedUpdateInput = {};
        if (title) updateData.title = title;
        if (description) updateData.description = description;
        if (status) updateData.status = status;
        if (priority) updateData.priority = priority as TicketPriority;
        if (assignedToId !== undefined) updateData.assignedToId = assignedToId;

        if (deviceType !== undefined) updateData.deviceType = deviceType;
        if (deviceModel !== undefined) updateData.deviceModel = deviceModel;
        if (serialNumber !== undefined) updateData.serialNumber = serialNumber;
        if (accessories !== undefined) updateData.accessories = accessories;
        if (checkInNotes !== undefined) updateData.checkInNotes = checkInNotes;
        if (isTerminal && cancellationReason) updateData.cancellationReason = cancellationReason;

        updateData.updatedById = userId;

        await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
             // We cannot use getTenantPrisma with tx because tx doesn't support $extends.
             // We must apply the tenant constraint manually.

             if (assignedToId && assignedToId !== existingTicket.assignedToId) {
                 const assignee = await tx.user.findFirst({
                     where: { id: assignedToId, tenantId: existingTicket.tenantId },
                     select: { id: true },
                 });

                 if (!assignee) {
                     throw new ValidationError(
                         'El técnico asignado no pertenece a tu organización',
                         'assignedToId'
                     );
                 }

                 const unavailableRecord = await tx.technicianUnavailability.findFirst({
                     where: {
                         userId: assignedToId,
                         user: { tenantId: existingTicket.tenantId },
                         startDate: { lte: new Date() },
                         endDate: { gte: new Date() },
                         isActive: true,
                     },
                 });

                 if (unavailableRecord) {
                     throw new ValidationError(
                         `El técnico seleccionado no está disponible (Motivo: ${unavailableRecord.reason}).`,
                         'assignedToId'
                     );
                 }
             }

             if (isTerminal && existingTicket.status !== 'CANCELLED' && existingTicket.status !== 'DELETED') {
                 if (existingTicket.partsUsed.length > 0) {
                     for (const usage of existingTicket.partsUsed) {
                         await tx.partUsage.delete({
                             where: { id: usage.id, ticketId: existingTicket.id }
                         });
                     }
                 }
             }

             await tx.ticket.update({
                 where: { id: ticketId, tenantId: existingTicket.tenantId },
                 data: updateData,
             });

             await tx.auditLog.create({
                data: {
                    action: assignedToId && assignedToId !== existingTicket.assignedToId ? 'TICKET_ASSIGNED' : 'TICKET_UPDATED',
                    module: 'TICKETS',
                    details: JSON.stringify({
                        id: existingTicket.id,
                        oldStatus: existingTicket.status,
                        newStatus: status,
                        assignedToId,
                    }),
                    userId,
                    tenantId: existingTicket.tenantId,
                    entityType: 'Ticket',
                    entityId: existingTicket.id,
                }
             });
        });

        if (status && status !== existingTicket.status) {
             try {
                 await notifyTicketStatusChange(
                    {
                        id: existingTicket.id,
                        ticketNumber: existingTicket.ticketNumber,
                        publicAccessToken: existingTicket.publicAccessToken,
                        title: title || existingTicket.title,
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
                        note: status === 'DELETED' ? undefined : (cancellationReason || undefined),
                        isInternal: status === 'DELETED',
                    }
                 );
             } catch (e) {
                 console.error('Notification error', e);
             }
        }

        if (assignedToId && assignedToId !== existingTicket.assignedToId) {
             try {
                 const updatedFullTicket = await tenantDb.ticket.findUnique({
                    where: { id: ticketId },
                    include: { customer: true, assignedTo: { select: SAFE_USER_SELECT } }
                 });
                 
                 if (updatedFullTicket) {
                     await notifyTechnicianAssigned({
                         id: updatedFullTicket.id,
                         ticketNumber: updatedFullTicket.ticketNumber,
                         publicAccessToken: updatedFullTicket.publicAccessToken,
                         title: updatedFullTicket.title,
                         status: updatedFullTicket.status,
                         tenantId: updatedFullTicket.tenantId,
                         customerId: updatedFullTicket.customerId,
                         customer: updatedFullTicket.customer,
                         assignedTo: updatedFullTicket.assignedTo || undefined,
                         assignedToId: updatedFullTicket.assignedToId,
                         deviceType: updatedFullTicket.deviceType || 'PC',
                         deviceModel: updatedFullTicket.deviceModel || ''
                     }, userName || 'Admin');
                 }
             } catch (e) {
                 console.error('Notification error', e);
             }
        }

        return true;
    }
}
