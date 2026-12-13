import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { isSuperAdmin } from '@/lib/authz';
import { renderToStream } from '@react-pdf/renderer';
import { InvoicePDF } from '@/components/pdf/InvoicePDF';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }

        const { id } = await params;
        const isSuperAdminUser = isSuperAdmin(session.user);

        const invoiceInclude = {
            tenant: true,
            customer: true,
            ticket: {
                include: {
                    partsUsed: {
                        include: {
                            part: true
                        }
                    }
                }
            },
            payments: true
        } as const;

        // Buscar la factura con toda la información necesaria
        const invoice = isSuperAdminUser
            ? await runWithSystemContext((db) =>
                db.invoice.findUnique({
                    where: { id },
                    include: invoiceInclude,
                })
            )
            : session.user.tenantId
                ? await getTenantPrisma(session.user.tenantId, session.user.id).invoice.findUnique({
                    where: { id },
                    include: invoiceInclude,
                })
                : null;

        if (!invoice) {
            return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 });
        }

        // Verificar permisos de tenant (a menos que sea super admin)
        if (!isSuperAdminUser && invoice.tenantId !== session.user.tenantId) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
        }

        // Transformar datos para el componente PDF (Prisma.Decimal -> number)
        const serializedInvoice = {
            ...invoice,
            laborCost: Number(invoice.laborCost),
            partsCost: Number(invoice.partsCost),
            subtotal: Number(invoice.subtotal),
            taxAmount: Number(invoice.taxAmount),
            discountAmount: Number(invoice.discountAmount),
            total: Number(invoice.total),
            ticket: {
                ...invoice.ticket,
                ticketNumber: invoice.ticket.ticketNumber || invoice.ticket.id.slice(0, 8),
                partsUsed: invoice.ticket.partsUsed.map(pu => ({
                    partName: pu.part.name,
                    quantity: pu.quantity,
                    unitPrice: Number(pu.part.price),
                    total: Number(pu.part.price) * pu.quantity
                }))
            }
        };

        // Generar el PDF
        const stream = await renderToStream(<InvoicePDF invoice={serializedInvoice} />);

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
                'Content-Disposition': `attachment; filename="factura-${invoice.invoiceNumber}.pdf"`,
            },
        });
    } catch (error) {
        console.error('Error generando PDF de factura:', error);
        return NextResponse.json(
            { error: 'Error al generar el PDF' },
            { status: 500 }
        );
    }
}
