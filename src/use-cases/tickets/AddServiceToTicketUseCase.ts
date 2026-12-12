import 'server-only';
import type { UserRole } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { AuthorizationError } from '@/lib/auth-utils';
import { ITicketRepository, PrismaTicketRepository } from '@/lib/repositories';

export interface AddServiceToTicketParams {
    ticketId: string;
    serviceId: string;
    tenantId: string;
    userId: string;
    userRole: UserRole;
    repo?: ITicketRepository;
}

export class AddServiceToTicketUseCase {
    static async execute({ ticketId, serviceId, tenantId, userId, userRole, repo }: AddServiceToTicketParams) {
        const tenantDb = getTenantPrisma(tenantId, userId);
        const ticketRepo = repo || new PrismaTicketRepository(tenantId, userId);

        const ticket = await ticketRepo.findById(ticketId);

        if (!ticket) {
            throw new Error('Ticket no encontrado');
        }

        if (ticket.tenantId !== tenantId) {
            throw new Error('No autorizado para editar este ticket');
        }

        if (userRole === 'TECHNICIAN' && ticket.assignedToId !== userId) {
            throw new AuthorizationError('Solo puedes agregar servicios a tickets asignados a ti');
        }

        const service = await tenantDb.serviceTemplate.findUnique({
            where: { id: serviceId },
        });

        if (!service) {
            throw new Error('Servicio no encontrado');
        }

        if (service.tenantId !== tenantId) {
            throw new Error('Servicio no pertenece a este tenant');
        }

        await tenantDb.ticketService.create({
            data: {
                ticketId,
                serviceId,
                name: service.name,
                laborCost: service.laborCost || 0,
            }
        });

        return true;
    }
}
