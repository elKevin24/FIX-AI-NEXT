import 'server-only';
import type { Prisma, UserRole } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { isSuperAdmin } from '@/lib/authz';
import { AuthorizationError } from '@/lib/auth-utils';

export interface RemovePartFromTicketParams {
    usageId: string;
    tenantId: string;
    userId: string;
    userRole: UserRole;
    email?: string | null;
}

export class RemovePartFromTicketUseCase {
    static async execute({ usageId, tenantId, userId, userRole, email }: RemovePartFromTicketParams) {
        const tenantDb = getTenantPrisma(tenantId, userId);
        const superAdmin = isSuperAdmin({ id: userId, email });

        await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
            const usage = await tx.partUsage.findUnique({
                where: { id: usageId },
                include: {
                    ticket: { select: { tenantId: true, assignedToId: true } },
                    part: { select: { tenantId: true } },
                }
            });

            if (!usage) {
                throw new Error('Uso de repuesto no encontrado');
            }

            if (!superAdmin && usage.ticket.tenantId !== tenantId) {
                throw new Error('No autorizado');
            }

            if (userRole === 'TECHNICIAN' && usage.ticket.assignedToId !== userId) {
                throw new AuthorizationError('Solo puedes remover repuestos de tickets asignados a ti');
            }

            await tx.partUsage.delete({
                where: { id: usageId }
            });

            await tx.auditLog.create({
                data: {
                    action: 'TICKET_UPDATED',
                    module: 'TICKETS',
                    details: JSON.stringify({ usageId, partId: usage.partId, quantity: usage.quantity, type: 'PART_REMOVED' }),
                    userId,
                    tenantId: usage.ticket.tenantId,
                    entityType: 'Ticket',
                    entityId: usage.ticketId,
                }
            });

        });

        return true;
    }
}
