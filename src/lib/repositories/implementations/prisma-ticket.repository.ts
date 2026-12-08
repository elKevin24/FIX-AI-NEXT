import 'server-only';
import { prisma } from '@/lib/prisma';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { ITicketRepository, TicketFilters, TicketCreateInput, TicketUpdateInput, TicketWithRelations } from '../interfaces/ticket.repository.interface';
import { TicketStatus, TicketPriority } from '@prisma/client';
import { SAFE_USER_SELECT, PUBLIC_USER_SELECT } from '@/lib/prisma-selects';

const PUBLIC_TICKET_SELECT = {
    id: true,
    ticketNumber: true,
    title: true,
    description: true,
    status: true,
    priority: true,
    deviceType: true,
    deviceModel: true,
    accessories: true,
    checkInNotes: true,
    createdAt: true,
    updatedAt: true,
    customer: {
        select: {
            name: true,
            phone: true,
        },
    },
    tenant: {
        select: {
            id: true,
            name: true,
        },
    },
    assignedTo: {
        select: PUBLIC_USER_SELECT,
    },
} as const;

export class PrismaTicketRepository implements ITicketRepository {
    constructor(
        private readonly tenantId: string,
        private readonly userId: string
    ) {}

    private get db() {
        return getTenantPrisma(this.tenantId, this.userId);
    }

    /**
     * Public lookup for ticket by full UUID, publicAccessToken, 8-char hex UUID prefix,
     * or formatted ticketNumber (e.g., SAT-2026-00001). Protected by public action rate-limiting
     * and returns only non-PII fields via PUBLIC_TICKET_SELECT.
     */
    static async findPublicByIdOrNumber(rawId: string) {
        if (typeof rawId !== 'string') return null;
        const id = rawId.trim().replace(/^#/, '');
        if (!id) return null;

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        if (isUuid) {
            let ticket = await prisma.ticket.findUnique({
                where: { id },
                select: PUBLIC_TICKET_SELECT,
            });

            if (!ticket) {
                ticket = await prisma.ticket.findFirst({
                    where: {
                        publicAccessToken: id,
                    },
                    select: PUBLIC_TICKET_SELECT,
                });
            }

            return ticket;
        }

        const isUuidPrefix = /^[0-9a-f]{8}$/i.test(id);
        if (isUuidPrefix) {
            const lowerPrefix = id.toLowerCase();
            return await prisma.ticket.findFirst({
                where: {
                    id: {
                        gte: `${lowerPrefix}-0000-0000-0000-000000000000`,
                        lte: `${lowerPrefix}-ffff-ffff-ffff-ffffffffffff`,
                    },
                },
                select: PUBLIC_TICKET_SELECT,
            });
        }

        const isTicketNumber = /^[A-Z]{2,6}-\d{4}-\d{3,8}$/i.test(id);
        if (isTicketNumber) {
            return await prisma.ticket.findFirst({
                where: {
                    ticketNumber: {
                        equals: id.toUpperCase(),
                        mode: 'insensitive',
                    },
                },
                select: PUBLIC_TICKET_SELECT,
            });
        }

        // Buscar por número de teléfono del cliente (formato: +502 XXXX-XXXX o similar)
        const phonePattern = /^[\d\s\-\+\(\)]+$/;
        if (phonePattern.test(id) && id.replace(/[\s\-\+\(\)]/g, '').length >= 7) {
            const normalizedPhone = id.replace(/[\s\-\+\(\)]/g, '');
            return await prisma.ticket.findFirst({
                where: {
                    customer: {
                        phone: {
                            contains: normalizedPhone,
                        },
                    },
                },
                select: PUBLIC_TICKET_SELECT,
                orderBy: { createdAt: 'desc' },
            });
        }

        return null;
    }

    static getTenantDb(tenantId: string, userId: string) {
        return getTenantPrisma(tenantId, userId);
    }

    async findById(id: string): Promise<TicketWithRelations | null> {
        return this.db.ticket.findUnique({
            where: { id },
            include: {
                customer: true,
                assignedTo: { select: SAFE_USER_SELECT },
                partsUsed: {
                    include: { part: true }
                }
            }
        }) as Promise<TicketWithRelations | null>;
    }

    async findByNumber(ticketNumber: string, tenantId: string): Promise<TicketWithRelations | null> {
        return this.db.ticket.findFirst({
            where: { ticketNumber, tenantId },
            include: {
                customer: true,
                assignedTo: { select: SAFE_USER_SELECT },
                tenant: true
            }
        }) as Promise<TicketWithRelations | null>;
    }

    async findMany(filters: TicketFilters): Promise<TicketWithRelations[]> {
        const { tenantId, status, priority, assignedToId, customerId, search, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = filters;
        
        const where: any = { tenantId };
        if (status) where.status = status;
        if (priority) where.priority = priority;
        if (assignedToId) where.assignedToId = assignedToId;
        if (customerId) where.customerId = customerId;
        if (search) {
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { ticketNumber: { contains: search, mode: 'insensitive' } }
            ];
        }

        return this.db.ticket.findMany({
            where,
            include: {
                customer: true,
                assignedTo: { select: SAFE_USER_SELECT },
                partsUsed: { include: { part: true } }
            },
            orderBy: { [sortBy]: sortOrder },
            skip: (page - 1) * limit,
            take: limit
        }) as Promise<TicketWithRelations[]>;
    }

    async create(data: TicketCreateInput): Promise<TicketWithRelations> {
        return this.db.ticket.create({
            data,
            include: {
                customer: true,
                assignedTo: { select: SAFE_USER_SELECT }
            }
        }) as Promise<TicketWithRelations>;
    }

    async update(id: string, data: TicketUpdateInput): Promise<TicketWithRelations> {
        return this.db.ticket.update({
            where: { id },
            data,
            include: {
                customer: true,
                assignedTo: { select: SAFE_USER_SELECT }
            }
        }) as Promise<TicketWithRelations>;
    }

    async updateStatus(id: string, status: TicketStatus, userId: string): Promise<TicketWithRelations> {
        return this.db.ticket.update({
            where: { id },
            data: { status, updatedById: userId },
            include: {
                customer: true,
                assignedTo: { select: SAFE_USER_SELECT }
            }
        }) as Promise<TicketWithRelations>;
    }

    async delete(id: string): Promise<TicketWithRelations> {
        return this.db.ticket.delete({
            where: { id },
            include: {
                customer: true,
                assignedTo: { select: SAFE_USER_SELECT }
            }
        }) as Promise<TicketWithRelations>;
    }

    async count(filters: TicketFilters): Promise<number> {
        const { tenantId, status, priority, assignedToId, customerId, search } = filters;
        
        const where: any = { tenantId };
        if (status) where.status = status;
        if (priority) where.priority = priority;
        if (assignedToId) where.assignedToId = assignedToId;
        if (customerId) where.customerId = customerId;
        if (search) {
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { ticketNumber: { contains: search, mode: 'insensitive' } }
            ];
        }

        return this.db.ticket.count({ where });
    }
}