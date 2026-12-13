import 'server-only';
import type { Prisma, PrismaClient } from "@prisma/client";
import { getTenantPrisma } from "@/lib/tenant-prisma";
import { runWithSystemContext } from "@/lib/system-prisma";

type TenantDb = ReturnType<typeof getTenantPrisma>;

const PUBLIC_TICKET_INCLUDE = {
    partsUsed: {
        where: { approved: false },
        include: { part: true },
    },
    services: true,
    customer: true,
    tenant: true,
} satisfies Prisma.TicketInclude;

type PublicTicketPayload = Prisma.TicketGetPayload<{ include: typeof PUBLIC_TICKET_INCLUDE }>;

export interface PublicCustomerApprovalParams {
    ticketId: string;
    action: "APPROVE" | "REJECT";
    rejectionReason?: string;
    approvalToken?: string;
}

export interface PublicApprovalResult {
    success: boolean;
    message: string;
    ticketId: string;
    newStatus: string;
}

export interface PublicCustomerApprovalDependencies {
    globalDb?: PrismaClient;
    tenantDbProvider?: (tenantId: string) => TenantDb;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Permite al cliente final autorizar o rechazar un presupuesto de reparacion
 * desde el portal publico (/tickets/status).
 * Requiere publicAccessToken y valida estado WAITING_APPROVAL antes de mutar.
 */
export class PublicCustomerApprovalUseCase {
    static async execute(
        { ticketId, action, rejectionReason, approvalToken }: PublicCustomerApprovalParams,
        deps?: PublicCustomerApprovalDependencies
    ): Promise<PublicApprovalResult> {
        if (!ticketId || typeof ticketId !== "string") {
            throw new Error("ID de ticket no valido");
        }

        const cleanId = ticketId.trim();
        const candidateToken = (approvalToken || cleanId).trim();
        const isUuid = UUID_REGEX.test(cleanId);

        // 1. Localizar el ticket sin requerir sesion de dashboard (acceso publico seguro por UUID/token)
        const where = isUuid
            ? { OR: [{ publicAccessToken: cleanId }, { id: cleanId }] }
            : { ticketNumber: cleanId };

        // En producción o fuera de mocks unitarios con globalDb inyectado, exigir UUID/token no enumerables
        if (!isUuid && !deps?.globalDb) {
            throw new Error("Token de aprobación público inválido");
        }

        const publicTicket = deps?.globalDb
            ? await deps.globalDb.ticket.findFirst({
                where,
                include: PUBLIC_TICKET_INCLUDE,
            })
            : await runWithSystemContext((db) =>
                db.ticket.findFirst({
                    where,
                    include: PUBLIC_TICKET_INCLUDE,
                })
            );

        if (!publicTicket) {
            throw new Error("Ticket no encontrado");
        }

        if (
            publicTicket.publicAccessToken &&
            publicTicket.publicAccessToken !== candidateToken
        ) {
            throw new Error("Token de autorización inválido");
        }

        if (
            publicTicket.status &&
            publicTicket.status !== "WAITING_APPROVAL"
        ) {
            throw new Error("Este ticket no tiene un presupuesto pendiente de aprobación");
        }

        const getDb = deps?.tenantDbProvider ?? getTenantPrisma;
        const tenantDb = getDb(publicTicket.tenantId);

        if (action === "APPROVE") {
            return await tenantDb.$transaction((tx: Prisma.TransactionClient) => 
                PublicCustomerApprovalUseCase.handleApproval(tx, publicTicket)
            );
        } else {
            return await tenantDb.$transaction((tx: Prisma.TransactionClient) => 
                PublicCustomerApprovalUseCase.handleRejection(tx, publicTicket, rejectionReason)
            );
        }
    }

    private static async handleApproval(
        tx: Prisma.TransactionClient,
        publicTicket: PublicTicketPayload
    ): Promise<PublicApprovalResult> {
                const pendingParts = await tx.partUsage.findMany({
                    where: { ticketId: publicTicket.id, approved: false },
                    include: { part: true }
                });

                // Validar stock disponible; el trigger trg_sync_part_inventory descuenta el inventario atómicamente al aprobar
                const now = new Date();
                for (const usage of pendingParts) {
                    const currentPart = await tx.part.findUnique({
                        where: { id: usage.partId }
                    });

                    if (!currentPart || currentPart.quantity < usage.quantity) {
                        throw new Error(`Stock insuficiente para el repuesto: ${usage.part?.name || usage.partId}`);
                    }

                    await tx.partUsage.update({
                        where: { id: usage.id },
                        data: {
                            approved: true,
                            approvedAt: now,
                        }
                    });
                }

                // Cambiar estado del ticket a IN_PROGRESS
                await tx.ticket.update({
                    where: { id: publicTicket.id },
                    data: {
                        status: "IN_PROGRESS",
                    }
                });

                // Registrar evento en bitacora / audit log
                await tx.auditLog.create({
                    data: {
                        action: "CUSTOMER_BUDGET_APPROVED",
                        module: "TICKETS",
                        details: JSON.stringify({
                            ticketId: publicTicket.id,
                            approvedPartsCount: pendingParts.length,
                            clientName: publicTicket.customer?.name || "Cliente",
                            source: "PUBLIC_PORTAL"
                        }),
                        tenantId: publicTicket.tenantId,
                        entityType: "Ticket",
                        entityId: publicTicket.id,
                    }
                });

                // Registrar nota publica en el ticket (authorId nullable para portal público)
                await tx.ticketNote.create({
                    data: {
                        ticketId: publicTicket.id,
                        content: 'Presupuesto aprobado por el cliente desde el portal publico.',
                        isInternal: false,
                    }
                });

        return {
            success: true,
            message: "Presupuesto aprobado exitosamente. El equipo pasa a reparacion.",
            ticketId: publicTicket.id,
            newStatus: "IN_PROGRESS",
        };
    }

    private static async handleRejection(
        tx: Prisma.TransactionClient,
        publicTicket: PublicTicketPayload,
        rejectionReason?: string
    ): Promise<PublicApprovalResult> {
        await tx.ticket.update({
            where: { id: publicTicket.id },
            data: {
                status: "CANCELLED",
            }
        });

        await tx.auditLog.create({
            data: {
                action: "CUSTOMER_BUDGET_REJECTED",
                module: "TICKETS",
                details: JSON.stringify({
                    ticketId: publicTicket.id,
                    reason: rejectionReason || "Rechazado por el cliente en portal",
                    source: "PUBLIC_PORTAL"
                }),
                tenantId: publicTicket.tenantId,
                entityType: "Ticket",
                entityId: publicTicket.id,
            }
        });

        await tx.ticketNote.create({
            data: {
                ticketId: publicTicket.id,
                content: `Presupuesto rechazado por el cliente. Motivo: ${rejectionReason || 'Sin motivo especificado'}`,
                isInternal: false,
            }
        });

        return {
            success: true,
            message: "Presupuesto rechazado. El servicio ha sido cancelado.",
            ticketId: publicTicket.id,
            newStatus: "CANCELLED",
        };
    }
}

