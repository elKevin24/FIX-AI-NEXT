import { auth } from '@/auth';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import TicketDetailView from './TicketDetailView';
import { getTicketTimeline } from '@/lib/timeline';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { serializeDecimal } from '@/lib/utils';
import { isSuperAdmin } from '@/lib/authz';
import { isAdmin as checkIsAdmin, hasPermission } from '@/lib/auth-utils';
import { Card, CardBody, Button } from '@/components/ui';
import type { UserRole } from '@prisma/client';

interface Props {
    params: Promise<{ id: string }>;
}

export const metadata = {
    title: 'Detalle de Ticket',
    description: 'Consulta y gestiona el estado, notas y repuestos de una orden de servicio.',
};

export default async function TicketDetailPage({ params }: Props) {
    const { id } = await params;
    const session = await auth();

    if (!session?.user?.id || !session?.user?.tenantId) {
        redirect('/login');
    }

    const { tenantId, id: userId, role } = session.user;
    const isSuperAdminUser = isSuperAdmin(session.user);
    const isAdmin = checkIsAdmin(role);

    // 1. Get DB Context
    // Use getTenantPrisma to automatically enforce tenant isolation
    const db = getTenantPrisma(tenantId, userId);

    const data = await (async () => {
        try {
        // 2. Fetch Ticket with STRICT Tenant Isolation
        // CRITICAL SECURITY: Always use getTenantPrisma to enforce tenant filtering
        // Using findFirst with explicit tenantId check eliminates race condition window

        const ticket = await db.ticket.findFirst({
            where: {
                id,
                tenantId, // CRITICAL: Explicit tenant filter
            },
            include: makeTicketInclude(),
        });

        if (!ticket) {
            // Either ticket doesn't exist or doesn't belong to this tenant
            notFound();
        }

        const canViewAllTickets =
            isSuperAdminUser || hasPermission(role as UserRole, 'canViewAllTickets');
        const canAccessTicket =
            canViewAllTickets ||
            ticket.assignedToId === userId ||
            (ticket.status === 'OPEN' && ticket.assignedToId === null);

        if (!canAccessTicket) {
            return { denied: true as const };
        }

        // 3. Fetch Available Resources (Technicians, Parts, Services)
        // These MUST be scoped to tenant.
        
        const availableUsers = await db.user.findMany({
            where: {
                role: {
                    in: ['ADMIN', 'TECHNICIAN'],
                },
                // status: 'AVAILABLE', // We might want to see even unavailable ones to reassign?
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
            },
            orderBy: {
                name: 'asc',
            },
            take: 200,
        });

        const availableParts = await db.part.findMany({
            where: {
                quantity: { gt: 0 },
            },
            orderBy: {
                name: 'asc',
            },
            take: 500,
        });

        const availableServices = await db.serviceTemplate.findMany({
            where: {
                isActive: true,
            },
            orderBy: {
                name: 'asc',
            },
            take: 200,
        });

        // 4. Serialize for Client Component
        const serializedParts = serializeDecimal(availableParts.map((part: any) => ({
            id: part.id,
            name: part.name,
            sku: part.sku,
            quantity: part.quantity,
            cost: part.cost,
            price: part.price,
            category: part.category,
            location: part.location,
            minStock: part.minStock,
        })));

        const serializedServices = availableServices.map((service: any) => ({
            id: service.id,
            name: service.name,
            laborCost: service.laborCost ? Number(service.laborCost) : 0,
        }));

        const serializedTicketServices = serializeDecimal(ticket.services?.map((s: any) => ({
            ...s,
            laborCost: s.laborCost ? Number(s.laborCost) : 0,
        })) || []);

        const maskedAttachments = (ticket.attachments || []).map((att: any) => ({
            ...att,
            url: `/api/tickets/${ticket.id}/attachments/${att.id}`,
        }));

        const timelineEvents = await getTicketTimeline(ticket.id, ticket.tenantId);

        return {
            ticket: serializeDecimal({
                ...ticket,
                attachments: maskedAttachments,
                services: serializedTicketServices,
            }),
            availableUsers: availableUsers.map((u: any) => ({...u, role: u.role as string})),
            serializedParts,
            serializedServices,
            timelineEvents,
        };
    } catch (error) {
        console.error('Error fetching ticket details:', error);
        notFound();
    }
})();

    if ('denied' in data && data.denied) {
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

    return (
        <TicketDetailView
            ticket={data.ticket}
            availableUsers={data.availableUsers}
            availableParts={data.serializedParts}
            availableServices={data.serializedServices}
            isSuperAdmin={isSuperAdminUser}
            isAdmin={isAdmin}
            currentUserId={userId}
            timelineEvents={data.timelineEvents}
        />
    );
}

function makeTicketInclude() {
    return {
        customer: true,
        assignedTo: {
            select: {
                id: true,
                name: true,
                email: true,
            },
        },
        tenant: {
            select: {
                id: true,
                name: true,
            },
        },
        notes: {
            include: {
                author: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            } as const,
        },
        partsUsed: {
            include: {
                part: true,
            },
            orderBy: {
                createdAt: 'desc',
            } as const,
        },
        services: {
            orderBy: {
                createdAt: 'desc',
            } as const,
        },
        attachments: {
            include: {
                uploadedBy: {
                    select: {
                        name: true,
                        email: true,
                    },
                },
            },
            orderBy: {
                createdAt: 'desc',
            } as const,
        },
        invoice: true,
    };
}
