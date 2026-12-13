import 'server-only';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { createNotification } from './notification-service';
import { sendEmail } from './email-service';
import { TicketCreatedEmail } from '@/emails/TicketCreated';
import { TicketStatusChangedEmail } from '@/emails/TicketStatusChanged';
import { TechnicianAssignedEmail } from '@/emails/TechnicianAssigned';
import { LowStockEmail } from '@/emails/LowStock';
import { PartsApprovalRequiredEmail } from '@/emails/PartsApprovalRequired';
import {
    getEmailTranslator,
    isEmailLocale,
    type EmailLocale,
} from '@/emails/i18n';

// --- Types ---

export interface TicketNotificationData {
    id: string;
    ticketNumber?: string | null;
    publicAccessToken?: string | null;
    title: string;
    description?: string;
    status: string;
    tenantId: string;
    customerId: string;
    deviceType?: string | null;
    deviceModel?: string | null;
    assignedToId?: string | null;
    customer: {
        id?: string;
        name: string;
        email?: string | null;
    };
    assignedTo?: {
        name?: string | null;
        email: string;
    } | null;
}

export function getPublicTicketLink(
    ticket: Pick<TicketNotificationData, 'id' | 'ticketNumber' | 'publicAccessToken'>
): string {
    const baseUrl = process.env['NEXT_PUBLIC_APP_URL'] || 'https://fix-ai-next.vercel.app';
    const token = ticket.publicAccessToken || ticket.ticketNumber || ticket.id;
    return `${baseUrl}/tickets/status/${token}`;
}

/**
 * i18n de emails (#87): el técnico recibe su propio `User.locale` y el
 * cliente el idioma por defecto del taller (`TenantSettings.locale`).
 * Cualquier fallo de BD cae a español para no bloquear la notificación.
 */
async function resolveUserEmailLocale(tenantId: string, userId: string): Promise<EmailLocale> {
    try {
        const db = getTenantPrisma(tenantId);
        const user = await db.user.findFirst({
            where: { id: userId },
            select: { locale: true },
        });
        return isEmailLocale(user?.locale) ? user.locale : 'es';
    } catch {
        return 'es';
    }
}

async function resolveTenantEmailLocale(tenantId: string): Promise<EmailLocale> {
    try {
        const db = getTenantPrisma(tenantId);
        const settings = await db.tenantSettings.findFirst({
            where: { tenantId },
            select: { locale: true },
        });
        return isEmailLocale(settings?.locale) ? settings.locale : 'es';
    } catch {
        return 'es';
    }
}

const STATUS_LABELS: Record<string, string> = {
    OPEN: 'Abierto',
    WAITING_APPROVAL: 'Esperando Aprobación',
    IN_PROGRESS: 'En Progreso',
    WAITING_FOR_PARTS: 'Esperando Repuestos',
    RESOLVED: 'Resuelto',
    CLOSED: 'Cerrado',
    CANCELLED: 'Cancelado',
    REJECTED: 'Rechazado',
    DELETED: 'Eliminado',
};

// --- Notification Functions ---

/**
 * Notifica al cliente que los repuestos propuestos requieren su aprobación.
 * Destinatarios: Cliente (Email) y Técnico asignado (In-app)
 */
export async function notifyPartsApprovalRequired(
    ticket: TicketNotificationData,
    part: { id: string; name: string; sku?: string | null },
    quantity: number,
    priceAtProposal: number,
    total: number,
) {
    const ticketRef = ticket.ticketNumber;

    // 1. Notificar al Técnico Asignado (In-app)
    if (ticket.assignedToId) {
        await createNotification({
            userId: ticket.assignedToId,
            tenantId: ticket.tenantId,
            type: 'INFO',
            title: 'Repuestos pendientes de aprobación',
            message: `El ticket #${ticketRef} espera la aprobación del cliente por "${part.name}" (${quantity} uds).`,
            link: `/dashboard/tickets/${ticket.id}`
        });
    }

    // 2. Notificar al Cliente (Email)
    if (ticket.customer.email) {
        const locale = await resolveTenantEmailLocale(ticket.tenantId);
        const tr = getEmailTranslator(locale);
        await sendEmail({
            to: ticket.customer.email,
            subject: tr('partsApproval.subject', { ticket: ticketRef ?? '' }),
            react: PartsApprovalRequiredEmail({
                customerName: ticket.customer.name,
                ticketNumber: ticketRef || '',
                ticketTitle: ticket.title,
                partName: part.name,
                partSku: part.sku || '',
                quantity,
                priceAtProposal,
                total,
                ticketLink: getPublicTicketLink(ticket),
                locale
            })
        });
    }
}

/**
 * Notifica cuando un ticket cambia de estado
 * Destinatarios: Cliente (Email) y Técnico asignado (In-app)
 */
export async function notifyTicketStatusChange(
    ticket: TicketNotificationData,
    { oldStatus, newStatus, note, isInternal }: { oldStatus: string; newStatus: string; note?: string; isInternal?: boolean }
) {
    const ticketRef = ticket.ticketNumber;
    const statusLabel = STATUS_LABELS[newStatus] || newStatus;

    // 1. Notificar al Técnico Asignado (In-app)
    if (ticket.assignedToId) {
        await createNotification({
            userId: ticket.assignedToId,
            tenantId: ticket.tenantId,
            type: 'INFO',
            title: 'Actualización de Ticket',
            message: `El ticket #${ticketRef} cambió de ${STATUS_LABELS[oldStatus] || oldStatus} a ${statusLabel}`,
            link: `/dashboard/tickets/${ticket.id}`
        });
    }


    // 2. Notificar al Cliente (Email)
    if (ticket.customer.email) {
        const locale = await resolveTenantEmailLocale(ticket.tenantId);
        const tr = getEmailTranslator(locale);
        await sendEmail({
            to: ticket.customer.email,
            subject: tr('ticketStatus.subject', { ticket: ticketRef ?? '' }),
            react: TicketStatusChangedEmail({
                customerName: ticket.customer.name,
                ticketNumber: ticketRef || '',
                ticketTitle: ticket.title,
                // El email traduce los estados crudos según su locale.
                oldStatus,
                newStatus,
                ticketLink: getPublicTicketLink(ticket),
                note: isInternal ? undefined : note,
                locale
            })
        });
    }
}

/**
 * Notifica al técnico cuando se le asigna un ticket
 */
export async function notifyTechnicianAssigned(
    ticket: TicketNotificationData,
    actorName: string
) {
    if (!ticket.assignedToId) return;

    const ticketRef = ticket.ticketNumber;

    // 1. In-app
    await createNotification({
        userId: ticket.assignedToId,
        tenantId: ticket.tenantId,
        type: 'INFO',
        title: 'Nuevo Ticket Asignado',
        message: `${actorName} te ha asignado el ticket #${ticketRef}: "${ticket.title}"`,
        link: `/dashboard/tickets/${ticket.id}`
    });

    // 2. Email
    if (ticket.assignedTo?.email) {
        const locale = await resolveUserEmailLocale(ticket.tenantId, ticket.assignedToId);
        const tr = getEmailTranslator(locale);
        await sendEmail({
             to: ticket.assignedTo.email,
             subject: tr('technicianAssigned.subject', { ticket: ticketRef ?? '' }),
             react: TechnicianAssignedEmail({
                 technicianName: ticket.assignedTo.name || 'Técnico',
                 ticketNumber: ticketRef || '',
                 ticketTitle: ticket.title,
                 assignedBy: actorName,
                 ticketLink: `${process.env['NEXT_PUBLIC_APP_URL'] || 'https://fix-ai-next.vercel.app'}/dashboard/tickets/${ticket.id}`,
                 locale
             })
        });
    }
}

/**
 * Notifica cuando se crea un nuevo ticket (Al creador y/o admin)
 */
export async function notifyTicketCreated(ticket: TicketNotificationData) {
    // Implementación opcional: Notificar al cliente que recibimos su equipo
    const ticketRef = ticket.ticketNumber;

    if (ticket.customer.email) {
        await sendEmail({
             to: ticket.customer.email,
             subject: `[FIX-AI] Orden recibida: #${ticketRef}`,
             react: TicketCreatedEmail({
                 customerName: ticket.customer.name,
                 ticketNumber: ticketRef || '',
                 ticketTitle: ticket.title,
                 deviceType: ticket.deviceType || '',
                 deviceModel: ticket.deviceModel || '',
                 ticketLink: getPublicTicketLink(ticket)
            })
        });
    }
}

/**
 * Alerta de stock bajo (Para Admins)
 */
export async function notifyLowStock(partName: string, currentQuantity: number, tenantId: string) {
    // Buscar administradores del tenant
    const db = getTenantPrisma(tenantId);
    const admins = await db.user.findMany({
        where: {
            role: 'ADMIN'
        },
        include: {
            tenant: { select: { name: true } }
        }
    });

    for (const admin of admins) {
        await createNotification({
            userId: admin.id,
            tenantId,
            type: 'WARNING',
            title: 'Alerta de Stock Bajo',
            message: `El repuesto "${partName}" tiene solo ${currentQuantity} unidades disponibles.`,
            link: '/dashboard/parts'
        });

        if (admin.email) {
            await sendEmail({
                to: admin.email,
                subject: `[FIX-AI] Alerta de stock bajo: ${partName}`,
                react: LowStockEmail({
                    partName,
                    currentQuantity,
                    tenantName: admin.tenant?.name || 'Mi taller',
                })
            });
        }
    }
}
