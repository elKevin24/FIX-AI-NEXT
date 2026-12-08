import 'server-only';
import type { UserRole } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { AuthorizationError } from '@/lib/auth-utils';

export interface RemoveServiceFromTicketParams {
    serviceUsageId: string;
    tenantId: string;
    userId: string;
    userRole: UserRole;
}

export class RemoveServiceFromTicketUseCase {
    static async execute({ serviceUsageId, tenantId, userId, userRole }: RemoveServiceFromTicketParams) {
        const tenantDb = getTenantPrisma(tenantId, userId);

        const usage = await tenantDb.ticketService.findUnique({
            where: { id: serviceUsageId },
            include: { ticket: true }
        });

        if (!usage) {
            throw new Error('Servicio no encontrado en el ticket');
        }

        if (usage.ticket.tenantId !== tenantId) {
            throw new Error('No autorizado para editar este ticket');
        }

        if (userRole === 'TECHNICIAN' && usage.ticket.assignedToId !== userId) {
            throw new AuthorizationError('Solo puedes eliminar servicios de tickets asignados a ti');
        }

        await tenantDb.ticketService.delete({
            where: { id: serviceUsageId }
        });

        return true;
    }
}
