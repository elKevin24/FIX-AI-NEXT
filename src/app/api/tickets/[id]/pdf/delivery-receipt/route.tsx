import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { isSuperAdmin } from '@/lib/authz';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { renderToStream } from '@react-pdf/renderer';
import { DeliveryReceiptPDF } from '@/components/pdf/DeliveryReceiptPDF';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.tenantId) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }

        const { id } = await params;
        const isSuperAdminUser = isSuperAdmin(session.user);
        const tenantId = session.user.tenantId;

        let ticket;

        if (isSuperAdminUser) {
            ticket = await runWithSystemContext((db) =>
                db.ticket.findUnique({
                    where: { id },
                    include: {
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
                            where: { isInternal: false },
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
                                createdAt: 'asc',
                            },
                        },
                    },
                })
            );
        } else {
            const tenantPrisma = getTenantPrisma(tenantId);
            ticket = await tenantPrisma.ticket.findUnique({
                where: { id },
                include: {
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
                        where: { isInternal: false },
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
                            createdAt: 'asc',
                        },
                    },
                },
            });
        }

        if (!ticket) {
            return NextResponse.json({ error: 'Ticket no encontrado' }, { status: 404 });
        }

        if (
            !isSuperAdminUser &&
            !hasPermission(session.user.role as UserRole, 'canViewAllTickets') &&
            ticket.assignedToId !== session.user.id
        ) {
            return NextResponse.json(
                { error: 'No tienes permiso para acceder a este ticket' },
                { status: 403 }
            );
        }

        // Verificar que el ticket esté completado (RESOLVED o CLOSED)
        if (ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED') {
            return NextResponse.json(
                { error: 'El comprobante de entrega solo está disponible para tickets resueltos o cerrados' },
                { status: 400 }
            );
        }

        // Generar el PDF
        const stream = await renderToStream(<DeliveryReceiptPDF ticket={ticket} />);

        // Convertir el stream a buffer
        const chunks: Buffer[] = [];
        for await (const chunk of stream) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const buffer = Buffer.concat(chunks);

        // Retornar el PDF con headers apropiados
        return new NextResponse(buffer, {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="comprobante-entrega-${ticket.id.slice(0, 8)}.pdf"`,
            },
        });
    } catch (error) {
        console.error('Error generando PDF:', error);
        return NextResponse.json(
            { error: 'Error al generar el PDF' },
            { status: 500 }
        );
    }
}
