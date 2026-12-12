import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { renderToStream } from '@react-pdf/renderer';
import QRCode from 'qrcode';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { isSuperAdmin } from '@/lib/authz';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';
import { Ticket80mmPDF } from '@/components/pdf/Ticket80mmPDF';
import type { Ticket80mmData } from '@/types/ticket80mm';

function resolveSafeOrigin(requestUrl: string): string {
    const fallback = new URL(requestUrl).origin;
    const rawEnv = process.env['NEXT_PUBLIC_APP_URL'] || process.env['AUTH_URL'];
    if (!rawEnv) return fallback;
    try {
        const parsed = new URL(rawEnv);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.origin;
        }
    } catch {
        // Usar el origen de la petición si la URL configurada no es válida
    }
    return fallback;
}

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

        const ticketInclude = {
            customer: true,
            assignedTo: { select: SAFE_USER_SELECT },
            tenant: {
                select: {
                    id: true,
                    name: true,
                },
            },
            services: true,
            partsUsed: {
                include: {
                    part: true,
                },
            },
        } satisfies Prisma.TicketInclude;

        type Ticket80mmRecord = Prisma.TicketGetPayload<{ include: typeof ticketInclude }>;

        let ticket: Ticket80mmRecord | null;
        if (isSuperAdminUser) {
            ticket = await runWithSystemContext((db) =>
                db.ticket.findUnique({
                    where: { id },
                    include: ticketInclude,
                })
            );
        } else {
            const tenantPrisma = getTenantPrisma(tenantId, session.user.id);
            ticket = await tenantPrisma.ticket.findUnique({
                where: { id },
                include: ticketInclude,
            });
        }

        if (!ticket) {
            return NextResponse.json({ error: 'Ticket no encontrado' }, { status: 404 });
        }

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
            assignedTo: ticket.assignedTo
                ? {
                    id: ticket.assignedTo.id,
                    name: ticket.assignedTo.name,
                    email: ticket.assignedTo.email,
                }
                : null,
            partsUsed: ticket.partsUsed.map((pu) => ({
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
            services: ticket.services.map((svc) => ({
                id: svc.id,
                name: svc.name,
                laborCost: svc.laborCost.toString(),
            })),
        };

        const { searchParams } = new URL(request.url);
        const showParts = searchParams.get('parts') !== 'false';
        const showServices = searchParams.get('services') !== 'false';
        const showCostSummary = searchParams.get('costs') !== 'false';
        const showQR = searchParams.get('qr') !== 'false';

        let qrDataUrl: string | null = null;
        if (showQR) {
            const origin = resolveSafeOrigin(request.url);
            // Prefer the opaque public access token so the QR never leaks the internal ticket id.
            const publicIdentifier = ticket.publicAccessToken || ticket.id;
            const statusUrl = new URL(`/tickets/status/${encodeURIComponent(publicIdentifier)}`, origin).toString();
            qrDataUrl = await QRCode.toDataURL(statusUrl, {
                width: 140,
                margin: 1,
                color: {
                    dark: '#000000',
                    light: '#FFFFFF',
                },
            });
        }

        const stream = await renderToStream(
            <Ticket80mmPDF
                ticket={ticketData}
                qrDataUrl={qrDataUrl}
                showParts={showParts}
                showServices={showServices}
                showCostSummary={showCostSummary}
            />
        );

        const chunks: Buffer[] = [];
        for await (const chunk of stream) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const buffer = Buffer.concat(chunks);

        const shortId = ticket.id.slice(0, 8).toUpperCase();
        const filename = `ticket-${shortId}.pdf`;
        const disposition = searchParams.get('inline') === 'true' ? 'inline' : 'attachment';

        return new NextResponse(buffer, {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `${disposition}; filename="${filename}"`,
                'Cache-Control': 'no-cache, no-store, must-revalidate',
            },
        });
    } catch (error) {
        console.error('Error generando PDF 80mm:', error);
        return NextResponse.json(
            { error: 'Error al generar el PDF del ticket 80mm' },
            { status: 500 }
        );
    }
}
