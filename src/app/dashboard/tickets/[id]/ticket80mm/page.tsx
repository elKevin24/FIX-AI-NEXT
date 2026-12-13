/**
 * Página para visualizar Ticket 80mm
 * Ruta: /dashboard/tickets/[id]/ticket80mm
 * Muestra el ticket en formato optimizado de 80mm con opciones de descarga/compartir
 * @author Senior Fullstack Developer
 */

import { auth } from '@/auth';
import { redirect, notFound } from 'next/navigation';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { isSuperAdmin } from '@/lib/authz';
import { hasPermission } from '@/lib/auth-utils';
import type { Prisma, UserRole } from '@prisma/client';
import TicketActions from '@/components/tickets/TicketActions';
import { Ticket80mmData } from '@/types/ticket80mm';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import { Card, CardBody, Button } from '@/components/ui';
import styles from './page.module.css';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';

interface Props {
    params: Promise<{ id: string }>;
}

export default async function Ticket80mmPage({ params }: Props) {
    const { id } = await params;
    const session = await auth();

    if (!session?.user?.id || !session?.user?.tenantId) {
        redirect('/login');
    }

    const { tenantId, id: userId } = session.user;
    const isSuperAdminUser = isSuperAdmin(session.user);

    const ticketInclude = {
        customer: true,
        tenant: { select: { id: true, name: true } },
        assignedTo: { select: SAFE_USER_SELECT },
        partsUsed: {
            include: { part: true },
        },
        services: true,
    } satisfies Prisma.TicketInclude;

    type Ticket80mmQueryResult = Prisma.TicketGetPayload<{ include: typeof ticketInclude }>;

    let ticket: Ticket80mmQueryResult | null;

    if (isSuperAdminUser) {
        ticket = await runWithSystemContext((db) =>
            db.ticket.findUnique({
                where: { id },
                include: ticketInclude,
            })
        );
    } else {
        const tenantPrisma = getTenantPrisma(tenantId, userId);
        // Obtener ticket con todas las relaciones necesarias
        ticket = await tenantPrisma.ticket.findUnique({
            where: { id },
            include: ticketInclude,
        });
    }

    if (!ticket) {
        notFound();
    }

    if (
        !isSuperAdminUser &&
        !hasPermission(session.user.role as UserRole, 'canViewAllTickets') &&
        ticket.assignedToId !== userId
    ) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para ver este ticket.
                            </p>
                            <Button as={Link} href="/dashboard/tickets" variant="primary" size="sm">
                                Volver a Tickets
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    // Workaround: Inferencia explícita para evitar errores con Prisma Client Extensions en arrays anidados
    type TicketPartUsage = (typeof ticket)['partsUsed'][number];
    type TicketService = (typeof ticket)['services'][number];

    // Mapear datos del ticket al formato Ticket80mmData
    const ticketData: Ticket80mmData = {
        id: ticket.id,
        publicAccessToken: ticket.publicAccessToken,
        ticketNumber: ticket.ticketNumber,
        title: ticket.title,
        description: ticket.description,
        status: ticket.status,
        priority: ticket.priority,
        deviceType: ticket.deviceType,
        deviceModel: ticket.deviceModel,
        serialNumber: ticket.serialNumber,
        accessories: ticket.accessories,
        checkInNotes: ticket.checkInNotes,
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
        estimatedCompletionDate: ticket.estimatedCompletionDate,
        dueDate: ticket.dueDate,
        customer: {
            id: ticket.customer.id,
            name: ticket.customer.name,
            email: ticket.customer.email,
            phone: ticket.customer.phone,
            dpi: ticket.customer.dpi,
            nit: ticket.customer.nit,
        },
        tenant: {
            id: ticket.tenant.id,
            name: ticket.tenant.name,
        },
        assignedTo: ticket.assignedTo ? {
            id: ticket.assignedTo.id,
            name: ticket.assignedTo.name,
            email: ticket.assignedTo.email,
        } : null,
        partsUsed: ticket.partsUsed.map((pu: TicketPartUsage) => ({
            id: pu.id,
            quantity: pu.quantity,
            part: {
                id: pu.part.id,
                name: pu.part.name,
                sku: pu.part.sku,
                cost: pu.part.cost.toString(),
                price: pu.part.price.toString(),
                category: pu.part.category,
            },
        })),
        services: ticket.services.map((s: TicketService) => ({
            id: s.id,
            name: s.name,
            laborCost: s.laborCost.toString(),
        })),
    };

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Ticket 80mm - Orden de Servicio"
                subtitle="Formato optimizado para impresión térmica y compartir"
                actions={
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <Button as={Link} href={`/dashboard/tickets/${id}`} variant="secondary" size="sm" leftIcon={<span aria-hidden="true">←</span>}>
                            Volver al Ticket
                        </Button>
                        <Button as={Link} href={`/dashboard/tickets/${id}/print-half-letter`} variant="primary" size="sm" leftIcon={<span aria-hidden="true">🖨️</span>}>
                            Formato Media Carta
                        </Button>
                    </div>
                }
            />

            <div className={styles['content']}>
                <TicketActions
                    ticket={ticketData}
                    showParts={true}
                    showServices={true}
                    showCostSummary={true}
                />
            </div>

            <div className={styles['instructions']}>
                <h2>💡 Instrucciones</h2>
                <ul>
                    <li>
                        <strong>📷 Imagen:</strong> Descarga el ticket como imagen PNG de alta resolución
                    </li>
                    <li>
                        <strong>📄 PDF:</strong> Descarga el ticket como PDF optimizado para 80mm
                    </li>
                    <li>
                        <strong>📱 Compartir:</strong> En dispositivos móviles, comparte por WhatsApp/Telegram
                    </li>
                    <li>
                        <strong>🖨️ Imprimir:</strong> Imprime directamente en impresora térmica de 80mm
                    </li>
                </ul>
            </div>
        </div>
    );
}
